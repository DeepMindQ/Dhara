#!/usr/bin/env python3
"""Dhara Naturals — label compositing pipeline v2 (VLM-guided quads).

Per product:
  1. start from the VLM-reported label bbox (percentages)
  2. refine locally: Otsu threshold inside a padded region, largest bright
     rectangular contour -> minAreaRect quad (falls back to the bbox rect)
  3. render the brand label artwork at the quad's aspect
     - portrait quads OK (aspect >= 0.62)
     - very wide quads (wrap bands) -> label centered at 1.4, white band stays
  4. perspective-warp into the quad, multiply original shading
  5. write to public/products/<slug>-sealed.png
"""
import sys, os, json
import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_label import render_label

BASE = "/home/z/my-project/public/products-v2"
OUT = "/home/z/my-project/public/products"
DEBUG = "/home/z/my-project/scripts/pdf-extract/debug"
os.makedirs(DEBUG, exist_ok=True)

# VLM-audited label bboxes (percent of 1024 image): x1,y1,x2,y2
VLM_BOXES = {
    "groundnut-oil": (38, 42, 62, 75),
    "coconut-oil": (41, 49, 64, 78),
    "sunflower-oil": (33, 45, 68, 78),
    "sesame-oil": (39, 44, 57, 74),
    "nuvupappu": (37, 54.8, 61, 77.3),
    "safflower-oil": (43, 44, 82, 70),
    "castor-oil": (35, 53, 64, 81),
    "mustard-oil": (39, 41, 58, 75),
    "buffalo-ghee": (30, 44, 76, 66),
    "cow-ghee": (18, 43, 72, 71),
    "honey": (29, 48, 70, 75),
    "jaggery-powder": (27, 55, 74, 85),
    "coconut-powder": (30, 52, 78, 77),
}

PRODUCTS = [
    dict(slug="groundnut-oil", name="GROUNDNUT OIL", eyebrow="WOOD PRESSED",
         material="COLD EXTRACTED · BELOW 40°C", origin="ANANTAPUR · ANDHRA PRADESH",
         telugu="గానుగ నూనె", net="NET 1 LITRE"),
    dict(slug="coconut-oil", name="COCONUT OIL", eyebrow="WOOD PRESSED",
         material="SULPHUR FREE · SOLAR DRIED", origin="TIPTUR · COPRA & KURUDI",
         telugu="గానుగ నూనె", net="NET 1 LITRE"),
    dict(slug="sunflower-oil", name="SUNFLOWER OIL", eyebrow="WOOD PRESSED",
         material="LIGHT & EVERYDAY", origin="TIPTUR · SUN DRIED",
         telugu="గానుగ నూనె", net="NET 1 LITRE"),
    dict(slug="sesame-oil", name="SESAME OIL", eyebrow="WOOD PRESSED",
         material="WHITE & BLACK SESAME", origin="VIJAYAWADA · SUN DRIED",
         telugu="నువ్వుల నూనె", net="NET 1 LITRE"),
    dict(slug="nuvupappu", name="NUVUPAPPU", eyebrow="SUN DRIED",
         material="SMALL BATCH SPECIALTY", origin="VIJAYAWADA",
         telugu="గానుగ నూనె", net="NET 1 LITRE"),
    dict(slug="safflower-oil", name="SAFFLOWER OIL", eyebrow="WOOD PRESSED",
         material="LIGHT & HEART-FRIENDLY", origin="TIPTUR · SUN DRIED",
         telugu="గానుగ నూనె", net="NET 1 LITRE"),
    dict(slug="castor-oil", name="CASTOR OIL", eyebrow="PURE PRESSED",
         material="TRADITIONAL STAPLE", origin="HYDERABAD",
         telugu="ఆముదం", net="NET 1 LITRE"),
    dict(slug="mustard-oil", name="MUSTARD OIL", eyebrow="WOOD PRESSED",
         material="PUNGENT & FULL-BODIED", origin="HYDERABAD · BLACK MUSTARD",
         telugu="ఆవాల నూనె", net="NET 1 LITRE"),
    dict(slug="buffalo-ghee", name="BUFFALO GHEE", eyebrow="BILONA CHURNED",
         material="HAND CHURNED · FARM FRESH", origin="OUR PARTNER FARMS",
         telugu="బిలోనా నెయ్యి", net="NET 500 g"),
    dict(slug="cow-ghee", name="COW GHEE", eyebrow="BILONA CHURNED",
         material="HAND CHURNED · GOLDEN GRAIN", origin="OUR PARTNER FARMS",
         telugu="బిలోనా నెయ్యి", net="NET 500 g"),
    dict(slug="honey", name="RAW HONEY", eyebrow="RAW & UNPROCESSED",
         material="MULTI-FLORAL · UNHEATED", origin="GUNTUR · WILD BLOSSOM",
         telugu="పచ్చి తేనె", net="NET 500 g"),
    dict(slug="jaggery-powder", name="JAGGERY POWDER", eyebrow="CHEMICAL FREE",
         material="SUGAR FREE · SUN DRIED", origin="VIJAYAWADA · SUGARCANE",
         telugu="బెల్లం పొడి", net="NET 500 g"),
    dict(slug="coconut-powder", name="COCONUT POWDER", eyebrow="FINE MILLED",
         material="SOFT · SNOW WHITE", origin="VIJAYAWADA",
         telugu="కొబ్బరి పొడి", net="NET 500 g"),
]

# manual quad overrides (px, order tl,tr,br,bl) — used after review if needed
MANUAL = {}


def order_corners(pts):
    d = pts.sum(axis=1)
    tl = pts[np.argmin(d)]
    br = pts[np.argmax(d)]
    diff = np.diff(pts, axis=1).reshape(-1)
    tr = pts[np.argmin(diff)]
    bl = pts[np.argmax(diff)]
    return np.array([tl, tr, br, bl], dtype=np.float32)


def quad_from_bbox(img, pct):
    h, w = img.shape[:2]
    x1, y1, x2, y2 = [v / 100.0 for v in pct]
    return np.array(
        [[x1 * w, y1 * h], [x2 * w, y1 * h], [x2 * w, y2 * h], [x1 * w, y2 * h]], np.float32
    )


def refine_quad(img, box):
    """Refine the VLM box with local Otsu; return (quad, method)."""
    h, w = img.shape[:2]
    xs, ys = box[:, 0], box[:, 1]
    x0, x1 = max(0, int(xs.min())), min(w, int(xs.max()))
    y0, y1 = max(0, int(ys.min())), min(h, int(ys.max()))
    bw, bh = x1 - x0, y1 - y0
    pad = int(0.12 * max(bw, bh))
    rx0, rx1 = max(0, x0 - pad), min(w, x1 + pad)
    ry0, ry1 = max(0, y0 - pad), min(h, y1 + pad)
    region = img[ry0:ry1, rx0:rx1]
    gray = cv2.cvtColor(region, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    _, bwimg = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
    bwimg = cv2.morphologyEx(bwimg, cv2.MORPH_CLOSE, k, iterations=2)
    contours, _ = cv2.findContours(bwimg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    best, best_score = None, 0
    box_area = bw * bh
    for c in contours:
        area = cv2.contourArea(c)
        if area < 0.30 * box_area:
            continue
        rect = cv2.minAreaRect(c)
        (cx, cy), (rw, rh), ang = rect
        # contour center should be near box center
        bcx, bcy = (x0 + x1) / 2, (y0 + y1) / 2
        if abs(cx + rx0 - bcx) > 0.45 * bw or abs(cy + ry0 - bcy) > 0.45 * bh:
            continue
        pts = cv2.boxPoints(rect) + np.array([rx0, ry0], np.float32)
        quad = order_corners(pts)
        fill = area / max(cv2.contourArea(quad), 1)
        if fill < 0.72:
            continue
        # overlap with VLM box
        qx0, qx1 = quad[:, 0].min(), quad[:, 0].max()
        qy0, qy1 = quad[:, 1].min(), quad[:, 1].max()
        ix = max(0, min(qx1, x1) - max(qx0, x0))
        iy = max(0, min(qy1, y1) - max(qy0, y0))
        inter = ix * iy
        if inter < 0.55 * (qx1 - qx0) * (qy1 - qy0):
            continue
        score = area * fill
        if score > best_score:
            best_score = score
            best = quad
    if best is not None:
        # never grow far beyond the VLM box
        e0 = np.linalg.norm(best[1] - best[0])
        e1 = np.linalg.norm(best[3] - best[0])
        ar = max(e0, e1) / max(min(e0, e1), 1)
        if 0.45 <= ar <= 3.6:
            return best, "otsu"
    return box, "vlm-box"


def target_quad(box):
    """Compute the artwork sub-quad: clamp aspect into [0.66, 1.5]."""
    e0 = np.linalg.norm(box[1] - box[0])  # top edge
    e1 = np.linalg.norm(box[3] - box[0])  # left edge
    W, H = max(e0, e1), min(e0, e1)
    ar = W / H
    if ar <= 1.5 and ar >= 0.66:
        return box, ar
    # recompute a centered sub-quad at clamped aspect
    c = box.mean(axis=0)
    if ar > 1.5:  # wide band -> center panel at 1.4
        nw, nh = W, W / 1.4
        if nh > H:
            nh = H
            nw = H * 1.4
    else:  # narrow -> center panel at 0.68
        nh, nw = H, H * 0.68
        if nw > W:
            nw = W
            nh = W / 0.68
    # direction vectors of the quad
    u = (box[1] - box[0]) / max(e0, 1e-6)  # along width
    v = (box[3] - box[0]) / max(e1, 1e-6)  # along height
    t0 = (e0 - nw) / 2
    s0 = (e1 - nh) / 2
    p = box[0] + u * t0 + v * s0
    q = np.array(
        [p, p + u * nw, p + u * nw + v * nh, p + v * nh], np.float32
    )
    return q, nw / nh


def _cylinder_compress(art, theta_deg):
    """Horizontal foreshortening of a flat label wrapping a cylinder.

    Visible columns compress toward the edges; art is rendered wider so the
    compressed result keeps its designed proportions.
    """
    th = np.deg2rad(theta_deg)
    h, w = art.shape[:2]
    u = np.linspace(0, 1, w, dtype=np.float32)
    # inverse map: source column for each visible column
    v = 0.5 + np.arcsin((2 * u - 1) * np.sin(th)) / (2 * th)
    map_x = np.tile((v * (w - 1)).astype(np.float32)[None, :], (h, 1))
    map_y = np.repeat(np.arange(h, dtype=np.float32)[:, None], w, axis=1)
    return cv2.remap(art, map_x, map_y, interpolation=cv2.INTER_LANCZOS4), th


def composite(img, box, p):
    h, w = img.shape[:2]
    quad, aspect = target_quad(box)
    # bottle-ish (portrait) quads wrap more than jar quads
    e0 = np.linalg.norm(quad[1] - quad[0])
    e1 = np.linalg.norm(quad[3] - quad[0])
    portrait = e1 > e0
    theta = 55.0 if portrait else 32.0
    # art is wider to survive compression
    stretch = 1.0 / (np.sin(np.deg2rad(theta)) / np.deg2rad(theta))
    art = render_label(
        p["name"], p["origin"], eyebrow=p["eyebrow"], material=p["material"],
        telugu=p.get("telugu"), net=p["net"], aspect=aspect * stretch, width=1250,
    )
    art = np.asarray(art.convert("RGB"))[:, :, ::-1].copy()  # BGR
    art, th = _cylinder_compress(art, theta)
    ah, aw = art.shape[:2]

    c = quad.mean(axis=0)
    quad_in = c + (quad - c) * 0.985
    src = np.array([[0, 0], [aw, 0], [aw, ah], [0, ah]], np.float32)
    M = cv2.getPerspectiveTransform(src, quad_in.astype(np.float32))
    warped = cv2.warpPerspective(art, M, (w, h), flags=cv2.INTER_LANCZOS4)

    # paint mask: quad area ∩ original bright (paper) area
    src_mask = np.full((ah, aw), 255, np.uint8)
    quad_mask = cv2.warpPerspective(src_mask, M, (w, h))
    # bright mask from original, sampled around the quad
    gx0 = int(max(0, quad[:, 0].min() - 12)); gx1 = int(min(w, quad[:, 0].max() + 12))
    gy0 = int(max(0, quad[:, 1].min() - 12)); gy1 = int(min(h, quad[:, 1].max() + 12))
    region = img[gy0:gy1, gx0:gx1]
    g = cv2.cvtColor(region, cv2.COLOR_BGR2GRAY)
    otsu_t, _ = cv2.threshold(cv2.GaussianBlur(g, (5, 5), 0), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    bright = np.zeros((h, w), np.uint8)
    bw_reg = (g > min(otsu_t, 165)).astype(np.uint8) * 255
    bw_reg = cv2.morphologyEx(bw_reg, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)), iterations=2)
    bright[gy0:gy1, gx0:gx1] = bw_reg
    paint = cv2.bitwise_and(quad_mask, bright)
    # slight dilation so art covers the paper edge fully, then feather
    paint = cv2.dilate(paint, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)), iterations=1)
    paint = cv2.GaussianBlur(paint, (5, 5), 0)

    # shading from the original label area (glass highlights & shadows)
    shade_mask = cv2.dilate(quad_mask, np.ones((9, 9), np.uint8))
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)
    shade = cv2.GaussianBlur(gray, (0, 0), 35)
    inner = shade[shade_mask > 0]
    m = inner.mean() if inner.size else 200.0
    shade = np.clip(shade / max(m, 1), 0.68, 1.32)
    # cylindrical brightness falloff: center bright, edges darker
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    # distance from quad center along the quad's width axis
    u = (box[1] - box[0]).astype(np.float32)
    un = u / max(np.linalg.norm(u), 1e-6)
    v = (box[3] - box[0]).astype(np.float32)
    vn = v / max(np.linalg.norm(v), 1e-6)
    c0 = box.mean(axis=0)
    rel = np.dstack([xx - c0[0], yy - c0[1]])
    tx = rel @ un  # along width, in px
    half_w = np.linalg.norm(box[1] - box[0]) / 2
    t = np.clip(tx / max(half_w, 1e-6), -1.2, 1.2)
    falloff = np.cos(np.clip(t * th * 1.12, -np.pi / 2, np.pi / 2)).astype(np.float32)
    falloff = 0.86 + 0.14 * falloff  # 1.0 center, 0.86 edges
    shade = np.clip(shade * falloff, 0.6, 1.32)
    shade = cv2.merge([shade] * 3)

    out = img.astype(np.float32)
    warped_shaded = np.clip(warped.astype(np.float32) * shade, 0, 255)
    m3 = cv2.merge([paint] * 3) / 255.0
    out = out * (1 - m3) + warped_shaded * m3
    return out.astype(np.uint8), aspect


def main():
    debug = "--debug" in sys.argv
    only = [a for a in sys.argv[1:] if not a.startswith("--")]
    report = {}
    for p in PRODUCTS:
        slug = p["slug"]
        if only and slug not in only:
            continue
        img = cv2.imread(f"{BASE}/{slug}.png")
        if img is None:
            print(f"MISS base {slug}")
            continue
        if slug in MANUAL:
            quad = np.array(MANUAL[slug], np.float32)
            method = "manual"
        else:
            box = quad_from_bbox(img, VLM_BOXES[slug])
            quad, method = refine_quad(img, box)
        out, aspect = composite(img, quad, p)
        cv2.imwrite(f"{OUT}/{slug}-sealed.png", out)
        print(f"OK {slug} method={method} aspect={aspect:.2f}")
        report[slug] = dict(method=method, aspect=round(float(aspect), 2))
        if debug:
            dbg = img.copy()
            cv2.polylines(dbg, [quad.astype(np.int32)], True, (0, 255, 0), 4)
            cv2.imwrite(f"{DEBUG}/quad-{slug}.png", dbg)
    json.dump(report, open(f"{DEBUG}/report.json", "w"), indent=1)


if __name__ == "__main__":
    main()
