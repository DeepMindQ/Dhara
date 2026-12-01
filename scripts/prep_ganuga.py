#!/usr/bin/env python3
"""Resize the uploaded Ganuga (wooden oil press) photo for web use."""
from PIL import Image

SRC = "/home/z/my-project/upload/pasted_image_1796087040953.png"
DST = "/home/z/my-project/public/brand/ganuga.jpg"

im = Image.open(SRC).convert("RGB")
# Hero frame is landscape; keep full scene, cap width at 1600px
if im.width > 1600:
    im = im.resize((1600, round(im.height * 1600 / im.width)), Image.LANCZOS)
im.save(DST, "JPEG", quality=82, optimize=True, progressive=True)
print("saved", DST, im.size)
