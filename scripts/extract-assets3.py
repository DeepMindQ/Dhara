#!/usr/bin/env python3
"""Dhara brand assets v3 — render PDF content WITHOUT the background photo,
so every brand element comes out with real transparency.

Outputs in /home/z/my-project/public/brand:
  emblem-eagle.png    eagle emblem (circle crest) — transparent
  poster-wordmark.png DHARA NATURALS + Rooted In Purity — transparent
  poster-ribbon.png   gold NOT JUST OIL ribbon — transparent
  emblem-hex.png      golden hexagon scene (raster w/ alpha) — transparent
  wordmark-gold.png   "A LEGACY OF PURITY" headline — transparent
  wordmark-purity.png "PURITY" headline — transparent
"""
import fitz
from PIL import Image
import os

SRC = "/home/z/my-project/upload/01Flex_compressed.pdf"
OUT = "/home/z/my-project/public/brand"
os.makedirs(OUT, exist_ok=True)

doc = fitz.open(SRC)
page = doc[0]

# remove the full-page background raster (xref 11) -> transparent 1x1
page.delete_image(11)

def render(clip, zoom, name):
    m = fitz.Matrix(zoom, zoom)
    pix = page.get_pixmap(matrix=m, clip=fitz.Rect(*clip), alpha=True)
    # pix has premultiplied? PyMuPDF gives straight alpha PNG
    p = f"/tmp/dhara-{name}.png"
    pix.save(p)
    im = Image.open(p).convert("RGBA")
    # autocrop on alpha
    bbox = im.getbbox()
    im2 = im.crop(bbox) if bbox else im
    im2.save(f"{OUT}/{name}.png")
    print(name, im2.size)
    return im2


# eagle emblem: centered top. PDF units (page 2592x5184)
render((860, 130, 1740, 760), 3, "emblem-eagle")
# full wordmark block: DHARA NATURALS + tagline (y 930..1160 approx) + laurels
render((600, 900, 2000, 1180), 3, "poster-wordmark")
# NOT JUST OIL ribbon
render((610, 1360, 2020, 1590), 3, "poster-ribbon")
# A LEGACY OF headline (raster xref51 at 474..2149, 1695..1919)
render((460, 1680, 2160, 1930), 2, "wordmark-gold")
# PURITY headline (raster xref31 at 639..1949, 2030..2269)
render((620, 2015, 1960, 2285), 2, "wordmark-purity")
# hexagon emblem: xref58 placed at (7, 2651)-(2522, 4804)
render((0, 2630, 2530, 4830), 1.2, "emblem-hex")
# small 'A UNIT OF EAGLEFLEET EXIM' line + whole crest region for reference
render((700, 60, 1900, 200), 3, "poster-unitline")

print("done")
