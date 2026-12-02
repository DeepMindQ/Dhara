#!/usr/bin/env python3
"""Extract Dhara Naturals brand assets from the poster PDF render.

Creates:
  - emblem-eagle.png      transparent eagle emblem (from top of poster)
  - emblem-hex.png        transparent golden hexagon + splash/press scene
  - poster-wordmark.png   transparent wordmark crop (DHARA NATURALS + tagline)
  - poster banner / hero hexagon crops for reference
"""
from PIL import Image, ImageFilter, ImageOps
import numpy as np

SRC = "/home/z/my-project/scripts/pdf-extract/hires-1.png"
OUT = "/home/z/my-project/public/brand"

page = Image.open(SRC).convert("RGB")
W, H = page.size  # 5400 x 10800


def crop_pct(x1, y1, x2, y2, margin=0.5):
    """Crop by poster percentages with margin in percent-of-box."""
    bw, bh = (x2 - x1) * W / 100, (y2 - y1) * H / 100
    mx, my = bw * margin, bh * margin
    box = (
        max(0, int(x1 * W / 100 - mx)),
        max(0, int(y1 * H / 100 - my)),
        min(W, int(x2 * W / 100 + mx)),
        min(H, int(y2 * H / 100 + my)),
    )
    return page.crop(box), box


def estimate_bg(im: Image.Image) -> tuple:
    a = np.asarray(im).astype(np.float32)
    h, w, _ = a.shape
    # sample border ring pixels (10% frame) for the background color
    t = int(min(h, w) * 0.10)
    ring = np.concatenate(
        [a[:t].reshape(-1, 3), a[-t:].reshape(-1, 3), a[:, :t].reshape(-1, 3), a[:, -t:].reshape(-1, 3)]
    )
    return tuple(np.median(ring, axis=0))


def alpha_from_bg(im: Image.Image, keep=0.28, fade=0.22, radius_frac=0.50):
    """Alpha from color distance to background + radial mask (for circular emblems)."""
    a = np.asarray(im).astype(np.float32)
    h, w, _ = a.shape
    bg = np.array(estimate_bg(im), dtype=np.float32)
    dist = np.sqrt(((a - bg) ** 2).sum(axis=2))  # 0..~441
    # normalize: distance where alpha becomes fully opaque
    full = keep * 120.0  # ~33 units
    soft = fade * 120.0
    alpha = np.clip((dist - soft) / max(full - soft, 1e-3), 0, 1)
    # radial mask: fade out beyond the emblem circle
    yy, xx = np.mgrid[0:h, 0:w]
    cy, cx = (h - 1) / 2, (w - 1) / 2
    r = np.sqrt(((xx - cx) / (w / 2)) ** 2 + ((yy - cy) / (h / 2)) ** 2)
    radial = np.clip((radius_frac + 0.06 - r) / 0.10, 0, 1)  # fade between r=... and +0.06
    alpha = np.minimum(alpha, radial)
    out = np.dstack([a.astype(np.uint8), (alpha * 255).astype(np.uint8)])
    return Image.fromarray(out, "RGBA")


def autocrop_alpha(im: Image.Image, thresh=12):
    a = np.asarray(im)[:, :, 3]
    mask = a > thresh
    ys, xs = np.where(mask)
    if len(xs) == 0:
        return im
    return im.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))


# ---------- 1. Eagle emblem ----------
eagle, _ = crop_pct(33, 2.2, 63, 14, margin=0.18)
em = alpha_from_bg(eagle, keep=0.30, fade=0.24, radius_frac=0.52)
em = autocrop_alpha(em)
em.save(f"{OUT}/emblem-eagle.png")
print("eagle:", em.size)

# ---------- 2. Golden hexagon scene ----------
hexscene, _ = crop_pct(15, 55, 84, 86, margin=0.06)
hexscene.save(f"{OUT}/poster-hex-scene.png")
print("hex scene (opaque):", hexscene.size)

# ---------- 3. Wordmark + tagline ----------
wm, _ = crop_pct(13, 15, 85, 25.2, margin=0.03)
wm_a = alpha_from_bg(wm, keep=0.26, fade=0.22, radius_frac=0.62)
wm_a = autocrop_alpha(wm_a)
wm_a.save(f"{OUT}/poster-wordmark.png")
print("wordmark:", wm_a.size)

# ---------- 4. NOT JUST OIL ribbon ----------
rib, _ = crop_pct(25, 28, 73, 32, margin=0.05)
rib_a = alpha_from_bg(rib, keep=0.30, fade=0.26, radius_frac=0.62)
rib_a = autocrop_alpha(rib_a)
rib_a.save(f"{OUT}/poster-ribbon.png")
print("ribbon:", rib_a.size)

# ---------- previews for VLM ----------
for name in ["emblem-eagle", "poster-wordmark", "poster-ribbon"]:
    im = Image.open(f"{OUT}/{name}.png")
    canvas = Image.new("RGB", im.size, (255, 255, 255))
    canvas.paste(im, (0, 0), im)
    canvas.thumbnail((640, 640), Image.LANCZOS)
    canvas.save(f"/home/z/my-project/scripts/pdf-extract/prev-{name}-white.png")
    canvas2 = Image.new("RGB", im.size, (36, 22, 10))
    canvas2.paste(im, (0, 0), im)
    canvas2.thumbnail((640, 640), Image.LANCZOS)
    canvas2.save(f"/home/z/my-project/scripts/pdf-extract/prev-{name}-dark.png")
print("previews saved")
