// Fix the misspelled "JAGGERAR" line on the jaggery label, v4:
// 1. Erase old ink ONLY on the clean label paper (x 378-614, before the
//    dark prop at x>=616), inpainting with a +/-10px window (handles bold
//    stroke cores).
// 2. Render "JAGGERY" (DejaVu Sans Bold), auto-positioned so it stays within
//    the visible label paper (right edge clamped to x<=608).
import sharp from "sharp";

const SRC = "public/products/jaggery-powder-sealed.png";

// clean-paper window on the label (left of the dark prop)
const RX = 378, RY = 598, RW = 236, RH = 74; // x 378-614, y 598-672
const INK_LUMA = 225;

const { data, info } = await sharp(SRC)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const W = info.width;

const lumaOf = (x, y) => {
  const i = (y * W + x) * 4;
  return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
};

// Pass 0: per-row paper average (bright pixels only) — fallback for dense blobs
const rowAvg = [];
for (let y = RY; y < RY + RH; y++) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let x = RX; x < RX + RW; x++) {
    if (lumaOf(x, y) > 230) {
      const i = (y * W + x) * 4;
      r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
    }
  }
  rowAvg.push(n ? [r / n, g / n, b / n] : [250, 240, 200]);
}

let changed = 0;
for (let iter = 0; iter < 3; iter++) {
  const updates = [];
  for (let y = RY; y < RY + RH; y++) {
    for (let x = RX; x < RX + RW; x++) {
      if (lumaOf(x, y) > INK_LUMA) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -10; dy <= 10; dy += 2) {
        for (let dx = -10; dx <= 10; dx += 2) {
          const nx = x + dx, ny = y + dy;
          if (nx < RX || nx >= RX + RW || ny < RY || ny >= RY + RH) continue;
          if (lumaOf(nx, ny) > INK_LUMA) {
            const i = (ny * W + nx) * 4;
            r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
          }
        }
      }
      let nr, ng, nb;
      if (n > 0) {
        nr = r / n; ng = g / n; nb = b / n;
      } else {
        // dense blob with no bright neighbours: fall back to the row's paper average
        const avg = rowAvg[y - RY] ?? [250, 240, 200];
        nr = avg[0]; ng = avg[1]; nb = avg[2];
      }
      const noise = (Math.random() - 0.5) * 5;
      updates.push([
        (y * W + x) * 4,
        Math.max(0, Math.min(255, nr + noise)),
        Math.max(0, Math.min(255, ng + noise)),
        Math.max(0, Math.min(255, nb + noise)),
      ]);
    }
  }
  for (const [i, r, g, b] of updates) {
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    changed++;
  }
}
console.log("ink pixels erased:", changed);

const cleaned = await sharp(data, {
  raw: { width: info.width, height: info.height, channels: 4 },
})
  .png()
  .toBuffer();

// Render the text at x=0 with text-anchor=start to measure true width
const FONT = 44;
const CX = 490; // centre of the visible label paper (left of the dark prop)
const svg1 = `<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg">
  <text x="0" y="646" font-family="DejaVu Sans" font-weight="bold"
    font-size="${FONT}" letter-spacing="2" fill="#2B1A0E" fill-opacity="0.95">JAGGERY</text>
</svg>`;
const raw1 = await sharp(Buffer.from(svg1))
  .raw()
  .toBuffer({ resolveWithObject: true });
let minX = 1e9, maxX = -1e9;
for (let y = 0; y < raw1.info.height; y++) {
  for (let x = 0; x < raw1.info.width; x++) {
    if (raw1.data[(y * raw1.info.width + x) * 4 + 3] > 40) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
  }
}
const textW = maxX - minX;
console.log("measured text width:", textW, "px (from", minX, "to", maxX, ")");
// centered on the label but clamped so the right edge stays left of the prop
let left = CX - Math.round(textW / 2);
const MAXR = 606;
if (left + textW > MAXR) left = MAXR - textW;
if (left < RX) left = RX;
console.log("placing text at left:", left, "right:", left + textW);

// sanity: confirm no old ink remains inside the erase window
let leftovers = 0;
for (let y = 605; y < 660; y++) {
  for (let x = 378; x < 614; x++) {
    if (lumaOf(x, y) < 160) leftovers++;
  }
}
console.log("leftover dark px in erase window:", leftovers);

const svg2 = `<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg">
  <text x="${left}" y="646" font-family="DejaVu Sans" font-weight="bold"
    font-size="${FONT}" letter-spacing="2" fill="#2B1A0E" fill-opacity="0.95">JAGGERY</text>
</svg>`;
const textLayer = await sharp(Buffer.from(svg2))
  .blur(0.35)
  .png()
  .toBuffer();

await sharp(cleaned)
  .composite([{ input: textLayer }])
  .png({ compressionLevel: 9 })
  .toFile("public/products/jaggery-powder-fixed.png");
console.log("fixed -> public/products/jaggery-powder-fixed.png");
