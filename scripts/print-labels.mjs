// Dhara Naturals — final label printing pipeline.
// Renders the exact brand label artwork per product, then asks the edit model
// to print it onto the blank white label of each base photo (with the artwork
// as a reference image), keeping the photo unchanged otherwise.
import ZAI from "z-ai-web-dev-sdk";
import fs from "node:fs/promises";
import { execSync } from "node:child_process";

const ROOT = "/home/z/my-project";
const BASE = `${ROOT}/public/products-v2`;
const OUT = `${ROOT}/public/products`;
const ART = `${ROOT}/scripts/label-art`;
await fs.mkdir(ART, { recursive: true });

const b64 = async (p) => `data:image/png;base64,${(await fs.readFile(p)).toString("base64")}`;

const PRODUCTS = [
  { slug: "groundnut-oil", name: "GROUNDNUT OIL", eyebrow: "WOOD PRESSED", material: "COLD EXTRACTED", origin: "ANANTAPUR · ANDHRA PRADESH", telugu: "గానుగ నూనె", net: "NET 1 LITRE", aspect: 0.85 },
  { slug: "coconut-oil", name: "COCONUT OIL", eyebrow: "WOOD PRESSED", material: "SULPHUR FREE · SOLAR DRIED", origin: "TIPTUR · COPRA & KURUDI", telugu: "గానుగ నూనె", net: "NET 1 LITRE", aspect: 0.85 },
  { slug: "sunflower-oil", name: "SUNFLOWER OIL", eyebrow: "WOOD PRESSED", material: "LIGHT & EVERYDAY", origin: "TIPTUR · SUN DRIED", telugu: "గానుగ నూనె", net: "NET 1 LITRE", aspect: 0.85 },
  { slug: "sesame-oil", name: "SESAME OIL", eyebrow: "WOOD PRESSED", material: "WHITE & BLACK SESAME", origin: "VIJAYAWADA · SUN DRIED", telugu: "నువ్వుల నూనె", net: "NET 1 LITRE", aspect: 0.85 },
  { slug: "nuvupappu", name: "NUVUPAPPU", eyebrow: "SUN DRIED", material: "SMALL BATCH SPECIALTY", origin: "VIJAYAWADA", telugu: "గానుగ నూనె", net: "NET 1 LITRE", aspect: 0.85 },
  { slug: "safflower-oil", name: "SAFFLOWER OIL", eyebrow: "WOOD PRESSED", material: "LIGHT & HEART-FRIENDLY", origin: "TIPTUR · SUN DRIED", telugu: "గానుగ నూనె", net: "NET 1 LITRE", aspect: 1.2 },
  { slug: "castor-oil", name: "CASTOR OIL", eyebrow: "PURE PRESSED", material: "TRADITIONAL STAPLE", origin: "HYDERABAD", telugu: "ఆముదం", net: "NET 1 LITRE", aspect: 0.9 },
  { slug: "mustard-oil", name: "MUSTARD OIL", eyebrow: "WOOD PRESSED", material: "PUNGENT & FULL-BODIED", origin: "HYDERABAD · BLACK MUSTARD", telugu: "ఆవాల నూనె", net: "NET 1 LITRE", aspect: 0.85 },
  { slug: "buffalo-ghee", name: "BUFFALO GHEE", eyebrow: "BILONA CHURNED", material: "HAND CHURNED · FARM FRESH", origin: "OUR PARTNER FARMS", telugu: "బిలోనా నెయ్యి", net: "NET 500 g", aspect: 1.25 },
  { slug: "cow-ghee", name: "COW GHEE", eyebrow: "BILONA CHURNED", material: "HAND CHURNED · GOLDEN", origin: "OUR PARTNER FARMS", telugu: "బిలోనా నెయ్యి", net: "NET 500 g", aspect: 1.25 },
  { slug: "honey", name: "RAW HONEY", eyebrow: "RAW & UNPROCESSED", material: "MULTI-FLORAL · UNHEATED", origin: "GUNTUR · WILD BLOSSOM", telugu: "పచ్చి తేనె", net: "NET 500 g", aspect: 1.3 },
  { slug: "jaggery-powder", name: "JAGGERY POWDER", eyebrow: "CHEMICAL FREE", material: "SUGAR FREE · SUN DRIED", origin: "VIJAYAWADA · SUGARCANE", telugu: "బెల్లం పొడి", net: "NET 500 g", aspect: 1.25 },
  { slug: "coconut-powder", name: "COCONUT POWDER", eyebrow: "FINE MILLED", material: "SOFT · SNOW WHITE", origin: "VIJAYAWADA", telugu: "కొబ్బరి పొడి", net: "NET 500 g", aspect: 1.25 },
];

const PROMPT = (p) =>
  `Print the label design from the second image onto the blank white paper label of the bottle in the first image. Copy the design EXACTLY — the circular crest badge, the brand name "DHARA NATURALS", the product name "${p.name}", every word, the gold frame and all colors — reproduced faithfully, sized to fill the blank white label area, following the bottle's curvature and the photo's lighting with realistic printed-paper shading. Keep the bottle, cap, background, props and lighting of the first image completely unchanged. The label print must be sharp and realistic.`;

// 1) render label artworks (all at once via python driver)
const artDriver = `${ART}/driver.py`;
await fs.access(`${ART}/${PRODUCTS[PRODUCTS.length - 1].slug}.png`).catch(async () => {
  await fs.writeFile(
    artDriver,
    `import sys, json\nsys.path.insert(0, '${ROOT}/scripts')\nfrom render_label import render_label\nspecs = json.load(open('${ART}/specs.json'))\nfor s in specs:\n    im = render_label(s['name'], s['origin'], eyebrow=s['eyebrow'], material=s['material'], telugu=s.get('telugu'), net=s['net'], aspect=s['aspect'], width=1150)\n    im.save(f"${ART}/{s['slug']}.png")\n    print('art', s['slug'])\n`
  );
  await fs.writeFile(`${ART}/specs.json`, JSON.stringify(PRODUCTS));
  execSync(`python3 ${artDriver}`, { stdio: "inherit" });
});

// 2) edit each base with its artwork reference
const zai = await ZAI.create();
const only = process.argv.slice(2);
const list = only.length ? PRODUCTS.filter((p) => only.includes(p.slug)) : PRODUCTS;
let ok = 0;
for (const p of list) {
  const out = `${OUT}/${p.slug}-sealed.png`;
  try {
    await fs.access(out);
    console.log(`skip existing ${p.slug}`);
    ok++;
    continue;
  } catch {}
  const photo = await b64(`${BASE}/${p.slug}.png`);
  const art = await b64(`${ART}/${p.slug}.png`);
  let done = false;
  for (let attempt = 1; attempt <= 3 && !done; attempt++) {
    try {
      const res = await zai.images.generations.edit({
        prompt: PROMPT(p),
        images: [{ url: photo }, { url: art }],
        size: "1024x1024",
      });
      const b = res?.data?.[0]?.base64;
      if (!b) throw new Error("no data");
      await fs.writeFile(out, Buffer.from(b, "base64"));
      console.log(`OK ${p.slug} (attempt ${attempt})`);
      done = true;
      ok++;
    } catch (err) {
      console.error(`ERR ${p.slug} attempt ${attempt}: ${err?.message ?? err}`);
      await new Promise((r) => setTimeout(r, 9000 * attempt));
    }
  }
  await new Promise((r) => setTimeout(r, 2500));
}
console.log(`done ${ok}/${list.length}`);
