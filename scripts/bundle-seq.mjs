// Sequential bundle label printing: one label per edit pass
import ZAI from "z-ai-web-dev-sdk";
import fs from "node:fs/promises";

const b64 = async (p) => `data:image/png;base64,${(await fs.readFile(p)).toString("base64")}`;
const zai = await ZAI.create();

let cur = await fs.readFile("/home/z/my-project/public/bundles/everyday-trio.png");

const steps = [
  {
    art: "/home/z/my-project/scripts/label-art/groundnut-oil.png",
    name: "GROUNDNUT OIL",
    where: "the taller amber glass oil bottle",
  },
  {
    art: "/home/z/my-project/scripts/label-art/sunflower-oil.png",
    name: "SUNFLOWER OIL",
    where: "the other amber glass oil bottle",
  },
  {
    art: "/home/z/my-project/scripts/label-art/jaggery-powder.png",
    name: "JAGGERY POWDER",
    where: "the glass jar of brown powder",
  },
];

for (let i = 0; i < steps.length; i++) {
  const s = steps[i];
  const scene = `data:image/png;base64,${cur.toString("base64")}`;
  const art = await b64(s.art);
  const res = await zai.images.generations.edit({
    prompt: `Print the label design from the second image onto the blank white paper label of ${s.where} in the first image. Copy the design exactly — circular crest badge, brand name "DHARA NATURALS", product name "${s.name}", gold frame, colors — sized to fill that blank white label, following the bottle curvature and photo lighting with realistic printed-paper shading. If that bottle already has a printed label, keep it unchanged. Keep the crate, all other products, background and lighting completely unchanged.`,
    images: [{ url: scene }, { url: art }],
    size: "1024x1024",
  });
  cur = Buffer.from(res.data[0].base64, "base64");
  console.log(`step ${i + 1} done`);
}
await fs.writeFile("/tmp/bundle-seq.png", cur);
console.log("saved /tmp/bundle-seq.png");
