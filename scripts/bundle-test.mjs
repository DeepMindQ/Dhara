// Test multi-label printing on a bundle scene
import ZAI from "z-ai-web-dev-sdk";
import fs from "node:fs/promises";

const b64 = async (p) => `data:image/png;base64,${(await fs.readFile(p)).toString("base64")}`;
const zai = await ZAI.create();

const scene = await b64("/home/z/my-project/public/bundles/everyday-trio.png");
const art1 = await b64("/home/z/my-project/scripts/label-art/groundnut-oil.png"); // amber bottle 1
const art2 = await b64("/home/z/my-project/scripts/label-art/sunflower-oil.png"); // amber bottle 2
const art3 = await b64("/home/z/my-project/scripts/label-art/jaggery-powder.png"); // powder jar

const res = await zai.images.generations.edit({
  prompt:
    'Print the label designs from the reference images onto the blank white labels of the matching products in the product photo. Print the "GROUNDNUT OIL" label on one amber oil bottle, the "SUNFLOWER OIL" label on the other amber oil bottle, and the "JAGGERY POWDER" label on the jar of brown powder. Copy each design exactly — circular crest badge, brand name "DHARA NATURALS", product name, gold frame, all colors — sized to fill each blank white label, following each bottle curvature and the photo lighting with realistic printed-paper shading. Keep the crate, products, background and lighting completely unchanged.',
  images: [{ url: scene }, { url: art1 }, { url: art2 }, { url: art3 }],
  size: "1024x1024",
});
await fs.writeFile("/tmp/bundle-test.png", Buffer.from(res.data[0].base64, "base64"));
console.log("saved /tmp/bundle-test.png");
