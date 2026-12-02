// Test: can the edit model print an exact label design onto a product photo?
import ZAI from "z-ai-web-dev-sdk";
import fs from "node:fs/promises";

const b64 = async (p) => `data:image/png;base64,${(await fs.readFile(p)).toString("base64")}`;

const zai = await ZAI.create();

const photo = await b64("/home/z/my-project/public/products-v2/groundnut-oil.png");
const label = await b64("/home/z/my-project/scripts/label-preview/oil.png");

const res = await zai.images.generations.edit({
  prompt:
    "Print the label design from the second image onto the blank white paper label of the bottle in the first image. Copy the design EXACTLY — every word, every letter, the circular crest badge, all colors and layout — reproduced faithfully at the label's position, following the bottle's curvature and the photo's lighting with realistic printed-on-paper shading. Keep the bottle, background, props and lighting of the first image completely unchanged.",
  images: [{ url: photo }, { url: label }],
  size: "1024x1024",
});
await fs.writeFile("/tmp/edit-test-a.png", Buffer.from(res.data[0].base64, "base64"));
console.log("saved /tmp/edit-test-a.png");
