#!/usr/bin/env python3
"""Dhara brand asset extraction v2 — robust.

Strategy:
  1. Hexagon emblem: template-match the embedded raster (extract-007) on the
     color-correct 150dpi render; take rendered pixels + the embedded smask
     (extract-008) as a true alpha channel.
  2. Eagle emblem + wordmark: flood-fill segmentation from borders on the
     render (background is a smooth dark gradient), then feather.
"""
import cv2
import numpy as np
from PIL import Image, ImageFilter

SRC = "/home/z/my-project/scripts/pdf-extract/hires-1.png"
EX = "/home/z/my-project/scripts/pdf-extract"
OUT = "/home/z/my-project/public/brand"

page = Image.open(SRC).convert("RGB")
W, H = page.size
page_a = np.asarray(page)

# ---------- 1. Hexagon emblem: template match ----------
tmpl = cv2.imread(f"{EX}/extract-007.jpg", cv2.IMREAD_COLOR)  # BGR
th, tw = tmpl.shape[:2]
# search only in lower half (y 45%..95%) to save time & avoid mismatches
y0, y1 = int(H * 0.45), int(H * 0.98)
sub = page_a[y0:y1]
res = cv2.matchTemplate(sub, tmpl, cv2.TM_CCOEFF_NORMED)
_, maxv, _, maxloc = cv2.minMaxLoc(res)
print(f"hex match: score={maxv:.3f} at page ({maxloc[0]}, {maxloc[1]+y0})")
px, py = maxloc[0], maxloc[1] + y0
rendered_hex = page_a[py : py + th, px : px + tw]

smask = cv2.imread(f"{EX}/extract-008.jpg", cv2.IMREAD_GRAYSCALE)
smask = cv2.resize(smask, (tw, th), interpolation=cv2.INTER_LANCZOS4)
# smask: white = opaque? In PDF, smask 0 = transparent, 255 = opaque.
alpha = smask.copy()
# trim near-transparent noise
alpha[alpha < 12] = 0

hex_rgba = np.dstack([rendered_hex, alpha])
hex_im = Image.fromarray(hex_rgba.astype(np.uint8))
# autocrop to alpha bbox
ys, xs = np.where(alpha > 8)
hex_im = hex_im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
hex_im.save(f"{OUT}/emblem-hex.png")
print("hex emblem:", hex_im.size)

# white & dark previews
for name, bgc in [("white", (255, 255, 255)), ("dark", (24, 14, 6))]:
    c = Image.new("RGB", hex_im.size, bgc)
    c.paste(hex_im, (0, 0), hex_im)
    c.thumbnail((560, 560), Image.LANCZOS)
    c.save(f"{EX}/prev-hex-{name}.png")

# ---------- 2. flood-fill background removal ----------
def flood_cut(im_rgb: np.ndarray, feather=2.0, tol=6.0):
    """Remove smooth dark gradient background: flood from borders through
    low local-color-change regions; unfilled area = foreground."""
    h, w, _ = im_rgb.shape
    small = cv2.resize(im_rgb, (w // 2, h // 2), interpolation=cv2.INTER_AREA)
    # local gradient magnitude per channel
    grad = np.zeros((small.shape[0], small.shape[1]), np.float32)
    for c in range(3):
        g = cv2.Sobel(small[:, :, c].astype(np.float32), cv2.CV_32F, 1, 1, ksize=3)
        grad += np.abs(g)
    # seed mask: border pixels
    seed = np.zeros(small.shape[:2], np.uint8)
    seed[0, :] = 1
    seed[-1, :] = 1
    seed[:, 0] = 1
    seed[:, -1] = 1
    # flood: BFS through pixels where gradient is low
    mask = seed.copy()
    from collections import deque

    q = deque(zip(*np.where(seed)))
    visited = seed.copy()
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < small.shape[0] and 0 <= nx < small.shape[1] and not visited[ny, nx]:
                visited[ny, nx] = 1
                # local change vs neighbor color
                d = np.abs(small[ny, nx].astype(np.float32) - small[y, x].astype(np.float32)).sum()
                if d < tol and grad[ny, nx] < 60:
                    mask[ny, nx] = 1
                    q.append((ny, nx))
    fg = ((1 - mask) * 255).astype(np.uint8)  # foreground
    # back to full size
    fg = cv2.resize(fg, (w, h), interpolation=cv2.INTER_LANCZOS4)
    # morphology: close small holes, open speckles
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, k)
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    # also remove faint regions: keep only strong components
    _, labels, stats, _ = cv2.connectedComponentsWithStats((fg > 60).astype(np.uint8), 8)
    strong = np.zeros_like(fg)
    for i in range(1, stats.shape[0]):
        if stats[i, cv2.CC_STAT_AREA] > 80:
            strong[labels == i] = fg[labels == i]
    alpha = strong
    # feather edges
    alpha = cv2.GaussianBlur(alpha, (0, 0), feather)
    return alpha


def cutout(box, name, feather=2.2, tol=6.0):
    crop = page_a[box[1] : box[3], box[0] : box[2]]
    alpha = flood_cut(crop, feather=feather, tol=tol)
    rgba = np.dstack([crop, alpha])
    im = Image.fromarray(rgba.astype(np.uint8))
    ys, xs = np.where(alpha > 10)
    if len(xs):
        im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    im.save(f"{OUT}/{name}.png")
    print(name, im.size)
    return im


def box_pct(x1, y1, x2, y2, margin=0.0):
    bx, by = (x2 - x1) * W / 100, (y2 - y1) * H / 100
    return (
        max(0, int(x1 * W / 100 - bx * margin)),
        max(0, int(y1 * H / 100 - by * margin)),
        min(W, int(x2 * W / 100 + bx * margin)),
        min(H, int(y2 * H / 100 + by * margin)),
    )


eagle = cutout(box_pct(31, 1.8, 65, 14.5, margin=0.06), "emblem-eagle")
wordmark = cutout(box_pct(12, 14.8, 86, 25.4, margin=0.02), "poster-wordmark")
ribbon = cutout(box_pct(24, 27.6, 74, 32.4, margin=0.02), "poster-ribbon")

# previews
for nm in ["emblem-eagle", "poster-wordmark", "poster-ribbon"]:
    im = Image.open(f"{OUT}/{nm}.png")
    for tag, bgc in [("white", (255, 255, 255)), ("dark", (24, 14, 6))]:
        c = Image.new("RGB", im.size, bgc)
        c.paste(im, (0, 0), im)
        c.thumbnail((640, 640), Image.LANCZOS)
        c.save(f"{EX}/prev-{nm}-{tag}.png")
print("done")
