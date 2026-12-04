// Dhara Naturals — catalog data
// Sourced from "DHARA NATURALS MATERIAL INFO.xlsx" (Sheet1)
// Oil pack pricing follows the sheet's volume tiers: 1L / 2L / 5L per-litre rates.

export type Pack = {
  id: string;
  label: string;
  sub: string;
  price: number;
  perUnit: string;
  save?: number;
};

/* Kitchen intelligence — how each item is made and how to use it.
   Values follow industry-standard figures for unrefined, cold-pressed
   products; smoke points are approximate. */
export type Specs = {
  method: string;
  temp: string;
  smokePoint?: string;
  bestFor: string;
  settling?: string;
  shelfLife: string;
  note?: string;
};

export type CatalogItem = {
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  category: "oils" | "ghee" | "sweeteners" | "pantry";
  material: string | null;
  source: string | null;
  image: string;
  unit: string;
  featured: boolean;
  sortOrder: number;
  packs: Pack[];
  specs?: Specs;
  // Food-label compliance (present on DB products; optional on catalog items)
  ingredients?: string;
  allergens?: string;
  storageNote?: string;
  netQty?: string;
  hsnCode?: string;
  fssaiLicence?: string;
};

const oilPacks = (
  p1: number,
  p2: number,
  p5: number
): Pack[] => [
  { id: "1l", label: "1 Litre", sub: "1 L", price: p1, perUnit: `₹${p1} / litre` },
  {
    id: "2l",
    label: "2 Litres",
    sub: "2 L",
    price: p2 * 2,
    perUnit: `₹${p2} / litre`,
    save: 2 * (p1 - p2),
  },
  {
    id: "5l",
    label: "5 Litres",
    sub: "5 L",
    price: p5 * 5,
    perUnit: `₹${p5} / litre`,
    save: 5 * (p1 - p5),
  },
];

const kgPacks = (perKg: number, withQuarter: boolean): Pack[] => {
  const packs: Pack[] = [];
  if (withQuarter) {
    packs.push({
      id: "250g",
      label: "250 g",
      sub: "250 g",
      price: Math.round(perKg / 4),
      perUnit: `₹${perKg} / kg`,
    });
  }
  packs.push({
    id: "500g",
    label: "500 g",
    sub: "500 g",
    price: Math.round(perKg / 2),
    perUnit: `₹${perKg} / kg`,
  });
  packs.push({
    id: "1kg",
    label: "1 kg",
    sub: "1 kg",
    price: perKg,
    perUnit: `₹${perKg} / kg`,
  });
  return packs;
};

export const CATALOG: CatalogItem[] = [
  {
    slug: "groundnut-oil",
    name: "Groundnut Oil",
    tagline: "Sun-dried Anantapur groundnuts, slow-pressed golden",
    description:
      "Handpicked groundnuts from the red soils of Anantapur (Khadiri & Lepakshi), dried under the sun and pressed slowly in small batches. The result is a nutty, golden oil exactly the way your grandmother knew it. Solar dried — nothing added, nothing removed.",
    category: "oils",
    material: "Solar Dried",
    source: "Anantapur (Khadiri & Lepakshi)",
    image: "/products/groundnut-oil-sealed.png",
    unit: "L",
    featured: true,
    sortOrder: 1,
    packs: oilPacks(400, 380, 360),
    specs: {
      method: "Wooden ganuga press",
      temp: "Below 40°C",
      smokePoint: "≈ 160°C",
      bestFor: "Frying, tempering & everyday cooking",
      settling: "3–5 days natural settling, cloth-filtered",
      shelfLife: "9–12 months in a cool dark place",
      note: "Solid deposits in winter are natural — unrefined oil keeps its seed character.",
    },
  },
  {
    slug: "coconut-oil",
    name: "Coconut Oil",
    tagline: "Sulphur-free Tiptur copra & kurudi",
    description:
      "Pressed from a careful mix of copra and kurudi coconuts sourced in Tiptur, and naturally sulphur-free. Expect a light, aromatic oil that is as good in the kitchen as it is on your hair and skin. Solar dried and sulphur free.",
    category: "oils",
    material: "Solar Dried, Sulphur Free",
    source: "Tiptur (Mix of Copra & Kurudi)",
    image: "/products/coconut-oil-sealed.png",
    unit: "L",
    featured: true,
    sortOrder: 2,
    packs: oilPacks(720, 700, 690),
    specs: {
      method: "Wooden ganuga press",
      temp: "Below 40°C",
      smokePoint: "≈ 175°C",
      bestFor: "Cooking, baking, hair & skin care",
      settling: "3–5 days natural settling, cloth-filtered",
      shelfLife: "12 months in a cool dark place",
      note: "Melts around 24°C — turning creamy or firm in winter is a fingerprint of purity.",
    },
  },
  {
    slug: "sunflower-oil",
    name: "Sunflower Oil",
    tagline: "Mild, sunny & everyday",
    description:
      "Sunflower seeds dried under the Tiptur sun and pressed in small runs for a mellow, light everyday cooking oil. Solar dried and single origin.",
    category: "oils",
    material: "Solar Dried",
    source: "Tiptur",
    image: "/products/sunflower-oil-sealed.png",
    unit: "L",
    featured: false,
    sortOrder: 3,
    packs: oilPacks(575, 560, 550),
    specs: {
      method: "Wooden ganuga press",
      temp: "Below 40°C",
      smokePoint: "≈ 160°C",
      bestFor: "Light cooking, salads & dressings",
      settling: "3–5 days natural settling, cloth-filtered",
      shelfLife: "9 months in a cool dark place",
    },
  },
  {
    slug: "sesame-oil",
    name: "Sesame Oil",
    tagline: "White & black sesame, bold & nutty",
    description:
      "Both white and black sesame, sun-dried in Vijayawada and pressed into a bold, nutty oil that belongs in tempering, marinades and old-fashioned sweets. Solar dried.",
    category: "oils",
    material: "Solar Dried",
    source: "Vijayawada",
    image: "/products/sesame-oil-sealed.png",
    unit: "L",
    featured: false,
    sortOrder: 4,
    packs: oilPacks(570, 560, 560),
    specs: {
      method: "Wooden ganuga press",
      temp: "Below 40°C",
      smokePoint: "≈ 175°C",
      bestFor: "Tempering, marinades & traditional sweets",
      settling: "3–5 days natural settling, cloth-filtered",
      shelfLife: "12 months in a cool dark place",
      note: "Available in white and black sesame presses.",
    },
  },
  {
    slug: "nuvupappu",
    name: "Nuvupappu",
    tagline: "A sun-dried Vijayawada specialty",
    description:
      "A solar-dried specialty from Vijayawada, pressed in small batches. Sun, seeds and patience — that is the whole recipe.",
    category: "oils",
    material: "Solar Dried",
    source: "Vijayawada",
    image: "/products/nuvupappu-sealed.png",
    unit: "L",
    featured: false,
    sortOrder: 5,
    packs: oilPacks(570, 560, 550),
    specs: {
      method: "Wooden ganuga press",
      temp: "Below 40°C",
      smokePoint: "≈ 175°C",
      bestFor: "Tempering & drizzling",
      settling: "3–5 days natural settling, cloth-filtered",
      shelfLife: "12 months in a cool dark place",
    },
  },
  {
    slug: "safflower-oil",
    name: "Safflower Oil",
    tagline: "Light & heart-friendly",
    description:
      "Safflower seeds from Tiptur, dried in the sun and pressed gently for a mild, light oil suited to everyday cooking. Solar dried.",
    category: "oils",
    material: "Solar Dried",
    source: "Tiptur",
    image: "/products/safflower-oil-sealed.png",
    unit: "L",
    featured: false,
    sortOrder: 6,
    packs: oilPacks(570, 530, 510),
    specs: {
      method: "Wooden ganuga press",
      temp: "Below 40°C",
      smokePoint: "≈ 160°C",
      bestFor: "Light sautéing & salads",
      settling: "3–5 days natural settling, cloth-filtered",
      shelfLife: "9 months in a cool dark place",
    },
  },
  {
    slug: "castor-oil",
    name: "Castor Oil",
    tagline: "The traditional household staple",
    description:
      "Castor beans sourced from Hyderabad and pressed into pure castor oil — the traditional staple for hair, skin and wellness rituals.",
    category: "oils",
    material: "Pure Pressed",
    source: "Hyderabad",
    image: "/products/castor-oil-sealed.png",
    unit: "L",
    featured: false,
    sortOrder: 7,
    packs: oilPacks(550, 530, 520),
    specs: {
      method: "Wooden ganuga press",
      temp: "Below 40°C",
      smokePoint: "—",
      bestFor: "External use — hair, skin & wellness rituals",
      settling: "3–5 days natural settling, cloth-filtered",
      shelfLife: "24 months in a cool dark place",
      note: "Not for cooking. Cold-pressed and hexane-free.",
    },
  },
  {
    slug: "mustard-oil",
    name: "Mustard Oil",
    tagline: "Pungent, deep & full-bodied",
    description:
      "Black mustard seeds from Hyderabad, sun-dried and pressed for a pungent, full-bodied oil that defines Indian tempering and marinades.",
    category: "oils",
    material: "Black Mustard",
    source: "Hyderabad",
    image: "/products/mustard-oil-sealed.png",
    unit: "L",
    featured: false,
    sortOrder: 8,
    packs: oilPacks(550, 530, 520),
    specs: {
      method: "Kachi ghani wooden press",
      temp: "Below 40°C",
      smokePoint: "≈ 200°C",
      bestFor: "Indian tempering, marinades & pickling",
      settling: "3–5 days natural settling, cloth-filtered",
      shelfLife: "12 months in a cool dark place",
    },
  },
  {
    slug: "buffalo-ghee",
    name: "Buffalo Ghee",
    tagline: "Hand-churned bilona, farm fresh",
    description:
      "Farm-fresh buffalo milk, cultured and hand-churned the traditional bilona way. Rich, golden and grainy — generous enough to be spooned straight from the jar.",
    category: "ghee",
    material: "Bilona Method (Buffalo)",
    source: "Our Partner Farms",
    image: "/products/buffalo-ghee-sealed.png",
    unit: "kg",
    featured: false,
    sortOrder: 9,
    packs: kgPacks(1400, true),
    specs: {
      method: "Hand-churned bilona",
      temp: "Slow-cooked on wood fire",
      smokePoint: "≈ 250°C",
      bestFor: "High-heat cooking, spooning over rice & rotis",
      shelfLife: "12 months; refrigerate in high summer",
      note: "Grainy texture and a nutty aroma are marks of the bilona method.",
    },
  },
  {
    slug: "cow-ghee",
    name: "Cow Ghee",
    tagline: "Bilona cow ghee, golden & aromatic",
    description:
      "Slow-cooked from cultured cow butter using the traditional bilona method at our partner farms. Aromatic, golden and deeply nourishing — the everyday ghee your kitchen deserves.",
    category: "ghee",
    material: "Bilona Method (Cow)",
    source: "Our Partner Farms",
    image: "/products/cow-ghee-sealed.png",
    unit: "kg",
    featured: true,
    sortOrder: 10,
    packs: kgPacks(2400, true),
    specs: {
      method: "Hand-churned bilona",
      temp: "Slow-cooked on wood fire",
      smokePoint: "≈ 250°C",
      bestFor: "High-heat cooking, spooning over rice & rotis",
      shelfLife: "12 months; refrigerate in high summer",
      note: "Grainy texture and a nutty aroma are marks of the bilona method.",
    },
  },
  {
    slug: "honey",
    name: "Multi-Floral Honey",
    tagline: "Raw & unpasteurised",
    description:
      "Raw, unpasteurised multi-floral honey from the wild blossoms around Guntur. Every jar carries the season it was harvested in — nothing heated, nothing blended.",
    category: "sweeteners",
    material: "Multi Floral",
    source: "Guntur",
    image: "/products/honey-sealed.png",
    unit: "kg",
    featured: true,
    sortOrder: 11,
    packs: kgPacks(460, true),
    specs: {
      method: "Wild-combed, raw & unpasteurised",
      temp: "Never heated above 40°C",
      smokePoint: "—",
      bestFor: "Tea, toast, desserts & daily spoons",
      shelfLife: "Keeps indefinitely; may crystallise naturally",
      note: "Crystallisation is raw honey proving it was never heated.",
    },
  },
  {
    slug: "jaggery-powder",
    name: "Jaggery Powder",
    tagline: "Sugar-free & chemical-free",
    description:
      "Sugar-free, chemical-free jaggery from Vijayawada sugarcane, ground into a soft, sandy powder that melts into tea, coffee and traditional sweets.",
    category: "sweeteners",
    material: "Sugar-Free",
    source: "Vijayawada",
    image: "/products/jaggery-powder-sealed.png",
    unit: "kg",
    featured: false,
    sortOrder: 12,
    packs: kgPacks(180, false),
    specs: {
      method: "Boiled, settled & sun-dried",
      temp: "Open-pan boil, no additives",
      smokePoint: "—",
      bestFor: "Tea, coffee, sweets & everyday sweetness",
      shelfLife: "12+ months; keep dry and sealed",
      note: "Sugar-free and chemical-free — no sulphur bleaching.",
    },
  },
  {
    slug: "coconut-powder",
    name: "Coconut Powder",
    tagline: "Soft, snow-white & fine",
    description:
      "Fine, dry desiccated coconut milled in small batches — soft snow-white flakes for curries, bakes and breakfast bowls.",
    category: "pantry",
    material: "Fine Milled",
    source: "Vijayawada",
    image: "/products/coconut-powder-sealed.png",
    unit: "kg",
    featured: false,
    sortOrder: 13,
    packs: kgPacks(270, false),
    specs: {
      method: "Milled in small batches",
      temp: "Slow sun-drying before milling",
      smokePoint: "—",
      bestFor: "Curries, bakes & breakfast bowls",
      shelfLife: "9 months; keep dry and sealed",
    },
  },
];

export const CATEGORY_LABELS: Record<string, string> = {
  oils: "Cold-Pressed Oils",
  ghee: "Bilona Ghee",
  sweeteners: "Honey & Sweeteners",
  pantry: "Pantry",
};
