// Stamp the Dhara brand mark (droplet logo + wordmark) onto every product
// image so bottles read as officially branded product shots rather than raw
// AI renders. Uses sharp to rasterize logo.svg and build a branded stamp.
import sharp from "sharp";
import { readdir } from "node:fs/promises";

const PRODUCTS_DIR = "public/products";
const LOGO = "public/logo.svg";

// Rasterize the droplet logo.
const logoPng = await sharp(LOGO, { density: 300 })
  .resize(150, 150)
  .png()
  .toBuffer();

// Stamp: cream rounded card, thin walnut border, droplet, "Dhara" serif
// wordmark and spaced "NATURALS" — a branded seller seal.
const W = 260;
const svg = `<svg width="${W}" height="${W * 0.9}" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="${W - 8}" height="${W * 0.9 - 8}" rx="42"
    fill="#FDF6E3" fill-opacity="0.97" stroke="#8A5A24" stroke-opacity="0.6" stroke-width="6"/>
  <text x="${W / 2}" y="${W * 0.78}" text-anchor="middle"
    font-family="Georgia, 'Times New Roman', serif" font-size="42" font-weight="700"
    fill="#3A2313">Dhara</text>
  <text x="${W / 2}" y="${W * 0.85}" text-anchor="middle"
    font-family="'DejaVu Sans', Arial, sans-serif" font-size="17" letter-spacing="6"
    fill="#A96F14">NATURALS</text>
</svg>`;

const card = await sharp(Buffer.from(svg)).png().toBuffer();
const stamp = await sharp(card)
  .composite([{ input: logoPng, top: 14, left: 55 }])
  .png()
  .toBuffer();

const stampMeta = await sharp(stamp).metadata();

const files = (await readdir(PRODUCTS_DIR)).filter((f) => f.endsWith(".png"));
for (const file of files) {
  const path = `${PRODUCTS_DIR}/${file}`;
  const meta = await sharp(path).metadata();
  const w = meta.width ?? 1024;
  // stamp ~23% of image width, offset 3% from bottom-right
  const stampW = Math.round(w * 0.23);
  const stampH = Math.round((stampW * stampMeta.height) / stampMeta.width);
  const margin = Math.round(w * 0.03);
  const resized = await sharp(stamp).resize(stampW, stampH).png().toBuffer();
  await sharp(path)
    .composite([
      {
        input: resized,
        top: w - stampH - margin,
        left: w - stampW - margin,
      },
    ])
    .png({ compressionLevel: 9 })
    .toFile(path.replace(".png", "-branded.png"));
  console.log("stamped", file);
}
console.log("done:", files.length, "images");
