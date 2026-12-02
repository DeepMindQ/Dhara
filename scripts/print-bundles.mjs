// Bundle hero images: print the FRONT product's label (single edit pass per bundle)
import ZAI from "z-ai-web-dev-sdk";
import fs from "node:fs/promises";

const b64 = async (p) => `data:image/png;base64,${(await fs.readFile(p)).toString("base64")}`;
const zai = await ZAI.create();

const BUNDLES = [
  {
    scene: "/home/z/my-project/public/bundles/everyday-trio.png",
    art: "/home/z/my-project/scripts/label-art/groundnut-oil.png",
    name: "GROUNDNUT OIL",
    where: "the front amber glass oil bottle",
    out: "/home/z/my-project/public/bundles/everyday-trio.png",
  },
  {
    scene: "/home/z/my-project/public/bundles/grandmother-pack.png",
    art: "/home/z/my-project/scripts/label-art/cow-ghee.png",
    name: "COW GHEE",
    where: "the front glass jar of golden ghee",
    out: "/home/z/my-project/public/bundles/grandmother-pack.png",
  },
  {
    scene: "/home/z/my-project/public/bundles/ganuga-family-box.png",
    art: "/home/z/my-project/scripts/label-art/groundnut-oil.png",
    name: "GROUNDNUT OIL",
    where: "the front amber glass oil bottle",
    out: "/home/z/my-project/public/bundles/ganuga-family-box.png",
  },
  {
    scene: "/home/z/my-project/public/bundles/festival-sweets-kit.png",
    art: "/home/z/my-project/scripts/label-art/nuvupappu.png",
    name: "NUVUPAPPU",
    where: "the front amber glass oil bottle",
    out: "/home/z/my-project/public/bundles/festival-sweets-kit.png",
  },
];

for (const b of BUNDLES) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const scene = await b64(b.scene);
      const art = await b64(b.art);
      const res = await zai.images.generations.edit({
        prompt: `Print the label design from the second image onto the blank white paper label of ${b.where} in the first image. Copy the design exactly — circular crest badge, brand name "DHARA NATURALS", product name "${b.name}", gold frame, colors — sized to fill that blank white label, following the bottle curvature and the photo lighting with realistic printed-paper shading. Keep the crate, other products, background and lighting completely unchanged.`,
        images: [{ url: scene }, { url: art }],
        size: "1024x1024",
      });
      await fs.writeFile(b.out, Buffer.from(res.data[0].base64, "base64"));
      console.log(`OK ${b.out.split("/").pop()} (attempt ${attempt})`);
      break;
    } catch (err) {
      console.error(`ERR attempt ${attempt}: ${err?.message ?? err}`);
      await new Promise((r) => setTimeout(r, 9000 * attempt));
    }
  }
  await new Promise((r) => setTimeout(r, 2500));
}
