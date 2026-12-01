// Final cleanup: erase the stray "R" glyph at x 619-639, y 611-645 on the
// jaggery label (paper area left of the dark prop) using local inpainting.
import sharp from "sharp";

const FILE = "public/products/jaggery-powder-fixed.png";
const RX = 615, RY = 607, RW = 30, RH = 44; // x 615-645, y 607-651
const INK_LUMA = 225;

const { data, info } = await sharp(FILE)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const W = info.width;

const lumaOf = (x, y) => {
  const i = (y * W + x) * 4;
  return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
};

// row paper averages for fallback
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
for (let iter = 0; iter < 4; iter++) {
  const updates = [];
  for (let y = RY; y < RY + RH; y++) {
    for (let x = RX; x < RX + RW; x++) {
      if (lumaOf(x, y) > INK_LUMA) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -8; dy <= 8; dy += 2) {
        for (let dx = -8; dx <= 8; dx += 2) {
          const nx = x + dx, ny = y + dy;
          if (nx < RX - 6 || nx >= RX + RW + 6 || ny < RY - 4 || ny >= RY + RH + 4) continue;
          if (nx < 0 || nx >= W || ny < 0 || ny >= info.height) continue;
          if (lumaOf(nx, ny) > INK_LUMA) {
            const i = (ny * W + nx) * 4;
            r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
          }
        }
      }
      let nr, ng, nb;
      if (n > 0) { nr = r / n; ng = g / n; nb = b / n; }
      else { const avg = rowAvg[y - RY]; nr = avg[0]; ng = avg[1]; nb = avg[2]; }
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
console.log("R glyph pixels erased:", changed);

await sharp(data, {
  raw: { width: info.width, height: info.height, channels: 4 },
})
  .png({ compressionLevel: 9 })
  .toFile(FILE);
console.log("saved", FILE);
