#!/usr/bin/env python3
"""Build favicon set + og-image from the real Dhara crest assets."""
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import os

BRAND = "/home/z/my-project/public/brand"
FONTS = "/home/z/my-project/scripts/fonts"
PUBLIC = "/home/z/my-project/public"

# ---------- favicon: dark forest disc + gold rings + crest ----------
crest = Image.open(f"{BRAND}/emblem-eagle.png").convert("RGBA")


def disc_icon(size, disc_frac=0.94):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    R = int(size * disc_frac / 2)
    c = size // 2
    d.ellipse([c - R, c - R, c + R, c + R], fill=(178, 127, 43, 255))  # gold ring
    r2 = R - max(2, size // 40)
    d.ellipse([c - r2, c - r2, c + r2, c + r2], fill=(250, 246, 236, 255))  # paper ring
    r3 = r2 - max(1, size // 55)
    d.ellipse([c - r3, c - r3, c + r3, c + r3], fill=(178, 127, 43, 255))
    r4 = r3 - max(2, size // 30)
    d.ellipse([c - r4, c - r4, c + r4, c + r4], fill=(35, 74, 41, 255))  # green disc
    inner = int(r4 * 2 * 0.92)
    cw = inner
    chh = int(crest.height * inner / crest.width)
    if chh > inner:
        chh = inner
        cw = int(crest.width * inner / crest.height)
    cr = crest.resize((cw, chh), Image.LANCZOS)
    im.alpha_composite(cr, (c - cw // 2, c - chh // 2))
    return im


disc_icon(512).save(f"{PUBLIC}/logo.png")
disc_icon(180).save(f"{PUBLIC}/apple-touch-icon.png", sizes=[(180, 180)])
print("favicons done")

# ---------- og-image 1200x630: espresso poster with crest + wordmark + hex scene ----------
W, H = 1200, 630
og = Image.new("RGB", (W, H), (26, 16, 8))

# warm radial glow upper-left
glow = Image.new("L", (W, H), 0)
gd = ImageDraw.Draw(glow)
gd.ellipse([-260, -220, 620, 520], fill=90)
glow = glow.filter(ImageFilter.GaussianBlur(160))
warm = Image.new("RGB", (W, H), (174, 116, 42))
og = Image.composite(Image.blend(og, warm, 0.55), og, glow)
og = og.convert("RGB")

d = ImageDraw.Draw(og)
# double gold frame with notched corners
m, lw = 26, 3
d.rectangle([m, m, W - m, H - m], outline=(178, 127, 43), width=lw)
m2 = m + 10
d.rectangle([m2, m2, W - m2, H - m2], outline=(140, 97, 29), width=1)
# corner notches
for cx, cy in [(m, m), (W - m, m), (m, H - m), (W - m, H - m)]:
    d.line([(cx - 12, cy), (cx + 12, cy)], fill=(178, 127, 43), width=lw)
    d.line([(cx, cy - 12), (cx, cy + 12)], fill=(178, 127, 43), width=lw)

# left: crest + stacked lockup, vertically centered
crest_big = disc_icon(175, disc_frac=0.98)
og.paste(crest_big, (110, 105), crest_big)

f_brand = ImageFont.truetype(f"{FONTS}/cinzel-normal-700.ttf", 42)
f_sub = ImageFont.truetype(f"{FONTS}/cinzel-normal-400.ttf", 24)
f_tag = ImageFont.truetype(f"{FONTS}/fraunces-medium-italic.ttf", 38)


def track_w(text, font, tr):
    return sum(d.textlength(ch, font=font) for ch in text) + tr * (len(text) - 1)


def draw_track(x, y, text, font, fill, tr):
    for ch in text:
        d.text((x, y), ch, font=font, fill=fill)
        x += d.textlength(ch, font=font) + tr


x0 = 110
y = 310
w1 = track_w("DHARA", f_brand, 14)
draw_track(x0, y, "DHARA", f_brand, (216, 170, 84), 14)
draw_track(x0 + w1 + 18, y, "NATURALS", f_brand, (94, 140, 102), 14)
y += 74
d.line([x0, y, x0 + 470, y], fill=(178, 127, 43), width=2)
y += 16
f_tel = ImageFont.truetype(f"{FONTS}/noto-serif-telugu-600.ttf", 26)
segs = [("WOOD PRESSED", f_sub), ("  ·  ", f_sub), ("గానుగ నూనె", f_tel), ("  ·  ", f_sub), ("FARM DIRECT", f_sub)]
sx = x0
for txt, fnt in segs:
    d.text((sx, y), txt, font=fnt, fill=(240, 226, 196))
    sx += d.textlength(txt, font=fnt)
y += 46
d.text((x0, y), "Rooted In Purity", font=f_tag, fill=(122, 168, 130))

# right: hexagon emblem scene
hexem = Image.open(f"{BRAND}/emblem-hex.png").convert("RGBA")
hw = 370
hh = int(hexem.height * hw / hexem.width)
hexem = hexem.resize((hw, hh), Image.LANCZOS)
hx, hy = W - hw - 70, (H - hh) // 2 - 8
og.paste(hexem, (hx, hy), hexem)

og.save(f"{PUBLIC}/og-image.png", optimize=True)
print("og-image done", og.size)
