// Dhara Naturals — premium brand seal + PWA/share icons.
// 1. Stamps a circular "DHARA NATURALS · WOOD-PRESSED" seal (droplet logo +
//    arc text) onto every product photo so each shot reads as officially
//    branded merchandise. librsvg (via sharp) does not support <textPath>,
//    so arc text is laid out as per-character <text> elements, each rotated
//    onto the circle — plain <text> is confirmed to render.
// 2. Generates apple-touch-icon.png (512) and og-image.png (1200x630).
import sharp from "sharp";
import { readdir } from "node:fs/promises";

const PRODUCTS_DIR = "public/products";

// ---- Approximate advance widths (em) for DejaVu Serif Bold ----
const W = {
  A: 0.72, B: 0.67, C: 0.7, D: 0.75, E: 0.65, F: 0.62, G: 0.78, H: 0.76,
  I: 0.36, J: 0.36, K: 0.72, L: 0.6, M: 0.9, N: 0.76, O: 0.78, P: 0.65,
  Q: 0.78, R: 0.7, S: 0.65, T: 0.65, U: 0.74, V: 0.7, W: 1.0, X: 0.72,
  Y: 0.68, Z: 0.62, " ": 0.35, "-": 0.4, "·": 0.35, "&": 0.78,
  "4": 0.64, "0": 0.64, "°": 0.5,
};
const adv = (ch) => W[ch] ?? 0.72;

// ---- 1. Rasterize the droplet logo (wooden palette) at high density ----
const logoPng = await sharp("public/logo.svg", { density: 300 })
  .resize(560, 560)
  .png()
  .toBuffer();

// ---- 2. Arc text as rotated per-character <text> elements ----
// Top arc: chars run clockwise over the top, glyphs upright (up = outward).
// Bottom arc: chars run left->right through the bottom, glyphs upright
// (up = toward the centre). Both read naturally left to right.
function arcTextTop(text, { r, size, ls, fill, cx = 300, cy = 300 }) {
  const advances = [...text].map((ch) => adv(ch) * size + ls);
  const total = advances.reduce((a, b) => a + b, 0);
  let angle = -total / 2 / r; // radians, from 12 o'clock, + = clockwise
  const els = [];
  for (let i = 0; i < text.length; i++) {
    const half = advances[i] / 2 / r;
    angle += half;
    const deg = (angle * 180) / Math.PI;
    const x = cx + r * Math.sin(angle);
    const y = cy - r * Math.cos(angle);
    const ch = text[i] === "&" ? "&amp;" : text[i];
    els.push(
      `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" font-family="DejaVu Serif" ` +
        `font-weight="bold" font-size="${size}" fill="${fill}" ` +
        `text-anchor="middle" transform="rotate(${deg.toFixed(3)} ${x.toFixed(2)} ${y.toFixed(2)})">${ch}</text>`
    );
    angle += half;
  }
  return els.join("\n  ");
}

function arcTextBottom(text, { r, size, ls, fill, cx = 300, cy = 300 }) {
  const advances = [...text].map((ch) => adv(ch) * size + ls);
  const total = advances.reduce((a, b) => a + b, 0);
  let angle = -total / 2 / r; // radians, from 6 o'clock, + = toward the right
  const els = [];
  for (let i = 0; i < text.length; i++) {
    const half = advances[i] / 2 / r;
    angle += half;
    const deg = (-angle * 180) / Math.PI;
    const x = cx + r * Math.sin(angle);
    const y = cy + r * Math.cos(angle);
    const ch = text[i] === "&" ? "&amp;" : text[i];
    els.push(
      `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" font-family="DejaVu Serif" ` +
        `font-weight="bold" font-size="${size}" fill="${fill}" ` +
        `text-anchor="middle" transform="rotate(${deg.toFixed(3)} ${x.toFixed(2)} ${y.toFixed(2)})">${ch}</text>`
    );
    angle += half;
  }
  return els.join("\n  ");
}

// ---- 3. Build the circular seal (600 viewBox, rendered at 1200px) ----
const SEAL = 1200;
const sealSvg = `<svg width="${SEAL}" height="${SEAL}" viewBox="0 0 600 600"
  xmlns="http://www.w3.org/2000/svg">
  <circle cx="300" cy="300" r="286" fill="#FDF6E3" fill-opacity="0.97"/>
  <circle cx="300" cy="300" r="286" fill="none" stroke="#8A5A24" stroke-width="9"/>
  <circle cx="300" cy="300" r="264" fill="none" stroke="#D9A13B" stroke-width="3.5"/>
  ${arcTextTop("DHARA NATURALS", { r: 208, size: 46, ls: 9, fill: "#3A2313" })}
  ${arcTextBottom("WOOD-PRESSED · PURE", { r: 254, size: 31, ls: 11, fill: "#A96F14" })}
  <circle cx="112" cy="300" r="7" fill="#D9A13B"/>
  <circle cx="488" cy="300" r="7" fill="#D9A13B"/>
</svg>`;

// seal disc without droplet, then droplet composited at the centre
const disc = await sharp(Buffer.from(sealSvg)).png().toBuffer();
const logoSize = Math.round(SEAL * 0.5);
const seal = await sharp(disc)
  .composite([
    {
      input: await sharp(logoPng).resize(logoSize, logoSize).png().toBuffer(),
      top: Math.round((SEAL - logoSize) / 2),
      left: Math.round((SEAL - logoSize) / 2),
    },
  ])
  .png()
  .toBuffer();

// ---- 4. Stamp every product photo (bottom-centre, ~27% width) ----
const files = (await readdir(PRODUCTS_DIR)).filter(
  (f) => f.endsWith(".png") && !f.endsWith("-sealed.png")
);
for (const file of files) {
  const path = `${PRODUCTS_DIR}/${file}`;
  const meta = await sharp(path).metadata();
  const w = meta.width ?? 1024;
  const sealW = Math.round(w * 0.27);
  const sealResized = await sharp(seal).resize(sealW, sealW).png().toBuffer();
  const left = Math.round((w - sealW) / 2);
  const top = (meta.height ?? w) - sealW - Math.round(w * 0.022);
  await sharp(path)
    .composite([{ input: sealResized, top, left }])
    .png({ compressionLevel: 9 })
    .toFile(`${PRODUCTS_DIR}/${file.replace(".png", "-sealed.png")}`);
  console.log("sealed", file);
}

// ---- 5. apple-touch-icon (512) — cream field, gold ring, droplet ----
const atiSvg = `<svg width="512" height="512" viewBox="0 0 512 512"
  xmlns="http://www.w3.org/2000/svg">
  <rect width="512" height="512" fill="#FDF6E3"/>
  <circle cx="256" cy="256" r="244" fill="none" stroke="#D9A13B" stroke-width="8"/>
  <circle cx="256" cy="256" r="226" fill="none" stroke="#8A5A24" stroke-width="3"/>
</svg>`;
await sharp(Buffer.from(atiSvg))
  .composite([
    {
      input: await sharp(logoPng).resize(330, 330).png().toBuffer(),
      top: 91,
      left: 91,
    },
  ])
  .png()
  .toFile("public/apple-touch-icon.png");
console.log("apple-touch-icon.png done");

// ---- 6. og-image (1200x630) — walnut field, droplet + wordmark ----
const ogSvg = `<svg width="1200" height="630" viewBox="0 0 1200 630"
  xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#2B1A0C"/>
  <circle cx="150" cy="315" r="360" fill="#D9A13B" fill-opacity="0.10"/>
  <rect x="0" y="0" width="1200" height="6" fill="#D9A13B" fill-opacity="0.8"/>
  <rect x="0" y="624" width="1200" height="6" fill="#D9A13B" fill-opacity="0.8"/>
  <text x="620" y="286" font-family="DejaVu Serif" font-weight="bold"
    font-size="104" fill="#F8F5EC">Dhara</text>
  <text x="624" y="342" font-family="DejaVu Sans" font-weight="bold"
    font-size="42" letter-spacing="26" fill="#D9A13B">NATURALS</text>
  <rect x="624" y="392" width="330" height="3" fill="#D9A13B" fill-opacity="0.6"/>
  <text x="624" y="452" font-family="DejaVu Sans" font-size="30"
    fill="#F8F5EC" fill-opacity="0.85">Wood-Pressed Oils · Bilona Ghee</text>
  <text x="624" y="496" font-family="DejaVu Sans" font-size="30"
    fill="#F8F5EC" fill-opacity="0.85">Raw Honey · Jaggery · Farm-Direct</text>
  <text x="624" y="560" font-family="DejaVu Sans" font-size="20"
    letter-spacing="4" fill="#D9A13B">GANUGA-PRESSED · NOTHING ADDED</text>
</svg>`;
const ogField = await sharp(Buffer.from(ogSvg)).png().toBuffer();
await sharp(ogField)
  .composite([
    {
      input: await sharp(logoPng).resize(380, 380).png().toBuffer(),
      top: 125,
      left: 150,
    },
  ])
  .png({ compressionLevel: 9 })
  .toFile("public/og-image.png");
console.log("og-image.png done");
console.log("done:", files.length, "products sealed");
