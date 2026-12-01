// Fix the "JAGGERAR" label on jaggery-powder, final approach:
// The label paper has two zones — cream (x<512, luma 180-235) and a natural
// golden-brown gradient (x 512-655, luma 60-110) as the label curves right.
// Erase old ink with per-zone thresholds so the gradient survives, then
// print "JAGGERY".
import sharp from "sharp";

const SRC = "public/products/jaggery-powder-sealed.png";
const OUT = "public/products/jaggery-powder-fixed.png";

const RX = 378, RY = 594, RW = 277, RH = 82; // x 378-655, y 594-676
const CREAM_X = 512; // left of this: cream paper; right: golden gradient

const { data, info } = await sharp(SRC)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const W = info.width;

const lumaOf = (x, y) => {
  const i = (y * W + x) * 4;
  return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
};

// Per-column background estimate: average of the brightest third of lumas.
// Letters are always darker than their local paper, in both cream and gold
// zones, so "ink" = clearly darker than the column background.
const bgCol = [];
for (let x = RX; x < RX + RW; x++) {
  const vals = [];
  for (let y = RY; y < RY + RH; y++) vals.push(lumaOf(x, y));
  vals.sort((a, b) => b - a);
  const k = Math.max(1, Math.ceil(vals.length / 3));
  let s = 0;
  for (let i = 0; i < k; i++) s += vals[i];
  bgCol.push(s / k);
}
const inkAt = (x, y) => {
  const bg = bgCol[x - RX];
  const l = lumaOf(x, y);
  return bg > 150 ? l < 130 : l < bg - 18;
};
const paperAt = (x, y) => {
  const bg = bgCol[x - RX];
  const l = lumaOf(x, y);
  return bg > 150 ? l >= 130 : l >= bg - 18;
};

let changed = 0;
for (let iter = 0; iter < 3; iter++) {
  const updates = [];
  for (let y = RY; y < RY + RH; y++) {
    for (let x = RX; x < RX + RW; x++) {
      if (!inkAt(x, y)) continue;
      // collect paper neighbours (same zone preference, else any)
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -10; dy <= 10; dy += 2) {
        for (let dx = -10; dx <= 10; dx += 2) {
          const nx = x + dx, ny = y + dy;
          if (nx < RX || nx >= RX + RW || ny < RY || ny >= RY + RH) continue;
          if (Math.sign(nx - CREAM_X) === Math.sign(x - CREAM_X) && paperAt(nx, ny)) {
            const i = (ny * W + nx) * 4;
            r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
          }
        }
      }
      if (n === 0) {
        // widen: any paper neighbour in any zone
        for (let dy = -12; dy <= 12; dy += 2) {
          for (let dx = -12; dx <= 12; dx += 2) {
            const nx = x + dx, ny = y + dy;
            if (nx < RX || nx >= RX + RW || ny < RY || ny >= RY + RH) continue;
            if (paperAt(nx, ny)) {
              const i = (ny * W + nx) * 4;
              r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
            }
          }
        }
      }
      if (n === 0) continue;
      const noise = (Math.random() - 0.5) * 6;
      updates.push([
        (y * W + x) * 4,
        Math.max(0, Math.min(255, r / n + noise)),
        Math.max(0, Math.min(255, g / n + noise)),
        Math.max(0, Math.min(255, b / n + noise)),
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

// Text: JAGGERY, DejaVu Sans Bold 44, spanning the same slot as the old word
const FONT = 44;
const textSvg = `<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg">
  <text x="380" y="646" font-family="DejaVu Sans" font-weight="bold"
    font-size="${FONT}" letter-spacing="2" fill="#2B1A0E" fill-opacity="0.95">JAGGERY</text>
</svg>`;
const textLayer = await sharp(Buffer.from(textSvg))
  .blur(0.35)
  .png()
  .toBuffer();

await sharp(cleaned)
  .composite([{ input: textLayer }])
  .png({ compressionLevel: 9 })
  .toFile(OUT);
console.log("fixed ->", OUT);
