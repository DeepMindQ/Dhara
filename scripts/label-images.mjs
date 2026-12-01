// Dhara Naturals — print real branded labels onto the blank bottle/jar
// labels of every catalog photo, so the gallery reads as a real store's
// inventory instead of AI renders with empty labels.
//
// Usage: node scripts/label-images.mjs [slug ...]   (no args = all)
import ZAI from "z-ai-web-dev-sdk";
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(process.cwd());
const DIR = path.join(ROOT, "public/products");

// Brand label artwork brief shared by every product. The model is asked to
// PRINT this design on the existing blank label, keeping photo, props and
// composition untouched.
const LABEL = (name, sub, note = "") =>
  `Two edits to this product photo. FIRST: on the blank paper label of the bottle, print a real label design exactly filling that blank label area: warm cream paper, at the top a small dark-brown hand-drawn water drop emblem, below it the brand name "DHARA NATURALS" in small dark-brown serif capital letters, then the product name "${name}" in larger dark letters, and at the bottom edge of the label a thin rule line with tiny capital letters "${sub}". Every word must be spelled EXACTLY as given, correct letters, no invented words: "DHARA NATURALS", "${name}", "${sub}". ${note}The print must look like real matte ink on slightly textured paper, with soft natural shadows, a faint vertical seam where the label wraps the bottle and one or two tiny natural wrinkles. SECOND: completely remove any floating logo card, badge or watermark overlay in the corners of the picture, filling that area with the clean background. Keep the glass, liquid, cap, background, props, lighting and the whole composition exactly the same as the original photo. Realistic natural product photography with subtle film grain.`;

// slug → { base file, printed product name, sub-line }
const PRODUCTS = [
  { slug: "groundnut-oil", file: "groundnut-oil.png", name: "GROUNDNUT OIL", sub: "WOOD PRESSED - ANANTAPUR" },
  { slug: "coconut-oil", file: "coconut-oil.png", name: "COCONUT OIL", sub: "WOOD PRESSED - TIPTUR" },
  { slug: "sunflower-oil", file: "sunflower-oil.png", name: "SUNFLOWER OIL", sub: "WOOD PRESSED - TIPTUR", note: "The label must be a flat rectangular paper label with straight horizontal lines of text, not a circular emblem. Line 1: DHARA NATURALS. Line 2 in larger letters: SUNFLOWER OIL. Line 3 at the bottom: WOOD PRESSED - TIPTUR. All text must be real readable letters, not decorative pseudo-lettering. " },
  { slug: "sesame-oil", file: "sesame-oil.png", name: "SESAME OIL", sub: "WOOD PRESSED - VIJAYAWADA" },
  { slug: "nuvupappu", file: "nuvupappu2.png", name: "NUVUPAPPU OIL", sub: "SUN DRIED - SMALL BATCH", note: "Print exactly three text lines on the label: first DHARA NATURALS, second NUVUPAPPU OIL, third SUN DRIED - SMALL BATCH. Do not print any extra decorative letter lines. " },
  { slug: "safflower-oil", file: "safflower-oil.png", name: "SAFFLOWER OIL", sub: "WOOD PRESSED - TIPTUR" },
  { slug: "castor-oil", file: "castor-oil.png", name: "CASTOR OIL", sub: "PURE PRESSED - HYDERABAD" },
  { slug: "mustard-oil", file: "mustard-oil.png", name: "MUSTARD OIL", sub: "WOOD PRESSED - HYDERABAD" },
  { slug: "buffalo-ghee", file: "buffalo-ghee2.png", name: "BUFFALO GHEE", sub: "BILONA CHURNED - FARM FRESH" },
  { slug: "cow-ghee", file: "cow-ghee2.png", name: "COW GHEE", sub: "BILONA CHURNED - FARM FRESH" },
  { slug: "honey", file: "honey.png", name: "RAW HONEY", sub: "MULTI-FLORAL - GUNTUR", note: "The product name RAW HONEY must be printed in large clear letters below the brand name, and MULTI-FLORAL - GUNTUR at the bottom. Do not replace the text with a circular emblem. " },
  { slug: "jaggery-powder", file: "jaggery-powder.png", name: "JAGGERY", sub: "POWDER - CHEMICAL FREE", note: "Print exactly three text lines on the label: first DHARA NATURALS, second JAGGERY in large letters, third POWDER - CHEMICAL FREE. JAGGERY ends with the letter Y. " },
  { slug: "coconut-powder", file: "coconut-powder.png", name: "COCONUT POWDER", sub: "FINE MILLED - VIJAYAWADA" },
];

const only = process.argv.slice(2);
const list = only.length ? PRODUCTS.filter((p) => only.includes(p.slug)) : PRODUCTS;

const RETRIES = 2;

async function editOne(zai, p) {
  const src = path.join(DIR, p.file);
  const buf = await fs.readFile(src);
  const dataUrl = `data:image/png;base64,${buf.toString("base64")}`;
  for (let attempt = 1; attempt <= RETRIES + 1; attempt++) {
    try {
      const res = await zai.images.generations.edit({
        prompt: LABEL(p.name, p.sub, p.note ?? ""),
        images: [{ url: dataUrl }],
        size: "1024x1024",
      });
      const b64 = res?.data?.[0]?.base64;
      if (!b64) throw new Error("no image data in response");
      const out = path.join(DIR, p.file.replace(".png", "-sealed.png"));
      await fs.writeFile(out, Buffer.from(b64, "base64"));
      console.log(`OK  ${p.slug} (attempt ${attempt}) -> ${path.basename(out)}`);
      return true;
    } catch (err) {
      console.error(`ERR ${p.slug} attempt ${attempt}: ${err?.message ?? err}`);
      await new Promise((r) => setTimeout(r, 8000 * attempt));
    }
  }
  return false;
}

const zai = await ZAI.create();
let ok = 0;
for (const p of list) {
  if (await editOne(zai, p)) ok += 1;
}
console.log(`done: ${ok}/${list.length} labeled`);
process.exit(ok === list.length ? 0 : 1);
