#!/usr/bin/env python3
"""Dhara Naturals — photoreal label renderer (v4, slot-based exact layout).

Every slot is measured with its real text (bbox height = b3-b1) and drawn at
(y - b1), so the flow math matches the drawing exactly. Auto-fit scale t
guarantees the stack fits between frame borders.
"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np
import os

FONTS = "/home/z/my-project/scripts/fonts"
BRAND = "/home/z/my-project/public/brand"

GREEN = (35, 74, 41, 255)
GOLD = (178, 127, 43, 255)
GOLD_DARK = (140, 97, 29, 255)
ESPRESSO = (43, 26, 12, 255)
PAPER = (250, 246, 236, 255)

SPEC = {
    "eyebrow": 0.027,
    "telugu": 0.040,
    "disc": 0.205,
    "brand": 0.052,
    "div": 0.030,
    "name": 0.088,
    "sub": 0.025,
    "tag": 0.037,
    "net": 0.023,
}
MIN_GAP = 0.020  # of W
GMULT = [1, 1, 1, 1, 0.7, 1, 0.9, 1, 0.9]  # after each slot, matched to draw order


def _font(name, size):
    return ImageFont.truetype(os.path.join(FONTS, name), max(12, int(size)))


def _track(dr, x, y, text, font, fill, tracking):
    for ch in text:
        dr.text((x, y), ch, font=font, fill=fill)
        x += dr.textlength(ch, font=font) + tracking


def _track_w(dr, text, font, tracking):
    return sum(dr.textlength(ch, font=font) for ch in text) + tracking * (len(text) - 1)


def _crest_disc(size: int) -> Image.Image:
    im = Image.new("RGBA", (size * 3, size * 3), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    cx = cy = size * 3 // 2
    R = size * 3 // 2 - 2
    dr.ellipse([cx - R, cy - R, cx + R, cy + R], fill=GOLD)
    r2 = R - max(3, size // 50)
    dr.ellipse([cx - r2, cy - r2, cx + r2, cy + r2], fill=PAPER)
    r3 = r2 - max(2, size // 80)
    dr.ellipse([cx - r3, cy - r3, cx + r3, cy + r3], fill=GOLD)
    r4 = r3 - max(3, size // 42)
    dr.ellipse([cx - r4, cy - r4, cx + r4, cy + r4], fill=GREEN)
    crest = Image.open(f"{BRAND}/emblem-eagle.png").convert("RGBA")
    inner = int(r4 * 2 * 0.90)
    cw = inner
    chh = int(crest.height * inner / crest.width)
    if chh > inner:
        chh = inner
        cw = int(crest.width * inner / crest.height)
    crest = crest.resize((cw, chh), Image.LANCZOS)
    im.alpha_composite(crest, (cx - cw // 2, cy - chh // 2))
    return im.resize((size, size), Image.LANCZOS)


_PAPER_CACHE = {}


def _paper(w, h):
    key = (w, h)
    if key not in _PAPER_CACHE:
        base = np.zeros((h, w, 3), np.float32)
        base[:, :] = PAPER[:3]
        rng = np.random.default_rng(42)
        noise = rng.normal(0, 2.0, (h, w, 1)).astype(np.float32)
        yy = np.arange(h, dtype=np.float32)
        streak = np.sin(yy[:, None] * 0.09 + 1.3) * 0.6 + np.sin(yy[:, None] * 0.31) * 0.3
        base += noise + streak[:, :, None] * 0.35
        arr = np.clip(base, 239, 253).astype(np.uint8)
        _PAPER_CACHE[key] = Image.fromarray(arr).convert("RGBA")
    return _PAPER_CACHE[key].copy()


def render_label(
    name: str,
    origin: str,
    eyebrow: str = "WOOD PRESSED",
    material: str = "COLD EXTRACTED · BELOW 40°C",
    telugu: str | None = None,
    net: str = "NET 1 LITRE",
    aspect: float = 1.38,
    width: int = 1400,
) -> Image.Image:
    W = width
    H = int(round(W / aspect))
    im = _paper(W, H)
    dr = ImageDraw.Draw(im)
    cx = W // 2

    # frame
    m = int(W * 0.040)
    lw = max(2, W // 400)
    dr.rectangle([m, m, W - m, H - m], outline=GOLD, width=lw)
    m2 = m + max(4, W // 170)
    dr.rectangle([m2, m2, W - m2, H - m2], outline=(178, 127, 43, 190), width=max(1, W // 650))
    pad = int(H * 0.022)
    inner_top, inner_bot = m2 + pad, H - m2 - pad
    ih = inner_bot - inner_top

    def build(t):
        """Return slots: list of dicts {measure_h, draw(y)} in order."""
        f_eye = _font("cinzel-normal-400.ttf", W * SPEC["eyebrow"] * t)
        f_tel = _font("noto-serif-telugu-600.ttf", W * SPEC["telugu"] * t)
        f_brand = _font("cinzel-normal-700.ttf", W * SPEC["brand"] * t)
        f_sub = _font("cinzel-normal-400.ttf", W * SPEC["sub"] * t)
        f_tag = _font("fraunces-medium-italic.ttf", W * SPEC["tag"] * t)
        f_net = _font("cinzel-normal-400.ttf", W * SPEC["net"] * t)
        # name: width auto-fit at this t
        fs = int(W * SPEC["name"] * t)
        f_name = _font("fraunces-bold.ttf", fs)
        while f_name.size > 14 and dr.textbbox((0, 0), name, font=f_name)[2] > W * 0.80:
            f_name = _font("fraunces-bold.ttf", f_name.size - 2)
        disc = int(min(W * SPEC["disc"] * t, ih * 0.26))

        slots = []

        def text_slot(text, font, fill, tracking, key):
            b = dr.textbbox((0, 0), text, font=font)
            hgt = b[3] - b[1]

            def draw(y):
                if tracking:
                    w = _track_w(dr, text, font, tracking)
                    _track(dr, cx - w / 2, y - b[1], text, font, fill, tracking)
                else:
                    dr.text((cx - (b[2] - b[0]) / 2, y - b[1]), text, font=font, fill=fill)

            return {"h": hgt, "draw": draw}

        slots.append(text_slot(eyebrow.upper(), f_eye, GOLD_DARK, W * 0.013, "eyebrow"))
        if telugu:
            slots.append(text_slot(telugu, f_tel, GREEN, 0, "telugu"))
        slots.append({"h": disc, "draw": lambda y: im.alpha_composite(_crest_disc(disc), (cx - disc // 2, int(y)))})
        # wordmark two-tone
        w1 = _track_w(dr, "DHARA", f_brand, W * 0.020)
        w2 = _track_w(dr, "NATURALS", f_brand, W * 0.020)
        bb = dr.textbbox((0, 0), "Ag", font=f_brand)
        gb = W * 0.030

        def draw_brand(y):
            x0 = cx - (w1 + gb + w2) / 2
            _track(dr, x0, y - bb[1], "DHARA", f_brand, GOLD_DARK, W * 0.020)
            _track(dr, x0 + w1 + gb, y - bb[1], "NATURALS", f_brand, GREEN, W * 0.020)

        slots.append({"h": bb[3] - bb[1], "draw": draw_brand})
        # divider
        hdiv = int(W * SPEC["div"])

        def draw_div(y):
            dvy = int(y + hdiv / 2)
            dw = W * 0.30
            dr.line([cx - dw / 2, dvy, cx - W * 0.022, dvy], fill=GOLD, width=max(2, W // 480))
            dr.line([cx + W * 0.022, dvy, cx + dw / 2, dvy], fill=GOLD, width=max(2, W // 480))
            dsz = max(5, W // 135)
            dr.polygon([(cx, dvy - dsz), (cx + dsz, dvy), (cx, dvy + dsz), (cx - dsz, dvy)], outline=GOLD, width=lw)

        slots.append({"h": hdiv, "draw": draw_div})
        slots.append(text_slot(name, f_name, ESPRESSO, 0, "name"))
        slots.append(text_slot(material.upper(), f_sub, GOLD_DARK, W * 0.010, "material"))
        slots.append(text_slot(origin.upper(), f_sub, GREEN, W * 0.011, "origin"))
        slots.append(text_slot("Rooted In Purity", f_tag, GREEN, 0, "tag"))

        net_slot = text_slot(net.upper(), f_net, ESPRESSO, W * 0.014, "net")
        return slots, net_slot

    # auto-fit
    t = 1.0
    while t > 0.5:
        slots, net_slot = build(t)
        gsum = sum(GMULT[: len(slots)])
        total = sum(s["h"] for s in slots) + MIN_GAP * W * gsum
        if total <= ih - 10:
            break
        t -= 0.02
    gsum = sum(GMULT[: len(slots)])
    stack_h = sum(s["h"] for s in slots)
    slack = ih - stack_h - net_slot["h"] - int(H * 0.018)
    gap = max(MIN_GAP * W, slack / gsum)
    y = inner_top + max(0, (slack - gap * gsum) * 0.5)

    for i, s in enumerate(slots):
        s["draw"](y)
        y += s["h"] + gap * GMULT[i]

    # net anchored at bottom + thin rule above it
    yb = int(inner_bot - net_slot["h"])
    net_slot["draw"](yb)
    yb2 = int(yb - W * 0.026)
    rl_w = W * 0.34
    dr.line([cx - rl_w / 2, yb2, cx + rl_w / 2, yb2], fill=(178, 127, 43, 220), width=max(1, W // 640))

    # paper depth vignette
    vig = Image.new("L", (W, H), 0)
    dv = ImageDraw.Draw(vig)
    dv.rectangle([0, 0, W, H], fill=16)
    dv.rectangle([int(W * 0.035), int(H * 0.035), int(W * 0.965), int(H * 0.965)], fill=0)
    vig = vig.filter(ImageFilter.GaussianBlur(W * 0.02))
    im.paste(Image.new("RGBA", (W, H), (118, 96, 62, 255)), (0, 0), vig)
    return im


if __name__ == "__main__":
    outdir = "/home/z/my-project/scripts/label-preview"
    os.makedirs(outdir, exist_ok=True)
    render_label(
        "GROUNDNUT OIL", "ANANTAPUR · ANDHRA PRADESH",
        eyebrow="WOOD PRESSED", material="COLD EXTRACTED · BELOW 40°C",
        telugu="గానుగ నూనె", net="NET 1 LITRE", aspect=1.38,
    ).save(f"{outdir}/oil.png")
    render_label(
        "COW GHEE", "FARM FRESH · PARTNER FARMS",
        eyebrow="BILONA CHURNED", material="HAND CHURNED · GOLDEN GRAIN",
        telugu="బిలోనా నెయ్యి", net="NET 500 g", aspect=1.14,
    ).save(f"{outdir}/ghee.png")
    render_label(
        "RAW HONEY", "GUNTUR · WILD BLOSSOM",
        eyebrow="RAW & UNPROCESSED", material="MULTI-FLORAL · UNHEATED",
        net="NET 500 g", aspect=1.22,
    ).save(f"{outdir}/honey.png")
    render_label(
        "JAGGERY POWDER", "VIJAYAWADA · SUGARCANE",
        eyebrow="CHEMICAL FREE", material="SUGAR FREE · SUN DRIED",
        net="NET 500 g", aspect=1.30,
    ).save(f"{outdir}/jaggery.png")
    render_label(
        "COCONUT OIL", "TIPTUR · COPRA & KURUDI",
        eyebrow="WOOD PRESSED", material="SULPHUR FREE · SOLAR DRIED",
        telugu="గానుగ నూనె", net="NET 1 LITRE", aspect=1.38,
    ).save(f"{outdir}/coconut.png")
    print("ok")
