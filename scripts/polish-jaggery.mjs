// Final polish for the jaggery label: feather-blend the two retouched zones
// (word area band + stray-R area) so their edges dissolve into the photo.
import sharp from "sharp";

const FILE = "public/products/jaggery-powder-fixed.png";

// zone definitions (content-aware fill areas only — no text pixels)
const ZONES = [
  { x: 615, y: 605, w: 32, h: 48 }, // stray-R area
  { x: 378, y: 648, w: 236, h: 24 }, // strip under the new word
];

const img = sharp(FILE);
const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;

for (const z of ZONES) {
  // margin region around the zone
  const MX = z.x - 8, MY = z.y - 8, MW = z.w + 16, MH = z.h + 16;
  const region = await sharp(data, {
    raw: { width: W, height: H, channels: 4 },
  })
    .extract({ left: MX, top: MY, width: MW, height: MH })
    .png()
    .toBuffer();

  const blurred = await sharp(region).blur(1.6).png().toBuffer();

  // feathered alpha mask: 255 inside zone minus 7px ramp
  const mask = Buffer.alloc(MW * MH);
  const FE = 7;
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
      // distance inside zone
      const dx = x - (z.x - MX), dy = y - (z.y - MY);
      const inside =
        dx >= -FE && dx <= z.w + FE && dy >= -FE && dy <= z.h + FE;
      let a = 0;
      if (dx >= 0 && dx < z.w && dy >= 0 && dy < z.h) a = 255;
      else if (inside) {
        // ramp based on how deep inside the feather ring
        const rx = dx < 0 ? dx + FE : dx >= z.w ? z.w + FE - dx : FE;
        const ry = dy < 0 ? dy + FE : dy >= z.h ? z.h + FE - dy : FE;
        a = Math.round(255 * Math.max(0, Math.min(rx, ry)) / FE);
      }
      mask[y * MW + x] = Math.max(0, Math.min(255, a));
    }
  }
  const maskPng = await sharp(mask, {
    raw: { width: MW, height: MH, channels: 1 },
  })
    .png()
    .toBuffer();
  const blurredRGBA = await sharp(blurred)
    .joinChannel(maskPng)
    .png()
    .toBuffer();

  // composite the feathered blurred patch over the region, then region back
  const patchedRegion = await sharp(region)
    .composite([{ input: blurredRGBA }])
    .png()
    .toBuffer();
  const base = await sharp(FILE).png().toBuffer();
  await sharp(base)
    .composite([{ input: patchedRegion, top: MY, left: MX }])
    .png({ compressionLevel: 9 })
    .toFile(FILE);
  console.log("polished zone", JSON.stringify(z));
}
console.log("done");
