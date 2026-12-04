// Social commerce data: seeded ratings & reviews, cross-sell mappings,
// curated bundles and stock hints. Client-side only — the storefront is a
// static export, so user-generated reviews/subscriptions live in localStorage
// (see reviews.ts / subscriptions.ts).
import { CATALOG, type CatalogItem } from "./catalog";

export type Review = {
  id: string;
  author: string;
  city?: string;
  rating: number; // 1..5
  date: string; // ISO date
  title: string;
  body: string;
  verified: boolean;
};

export const REVIEW_SEEDS: Record<string, Review[]> = {
  "groundnut-oil": [
    { id: "go1", author: "Lakshmi Devi", city: "Tirupati", rating: 5, date: "2026-11-18", title: "Tastes like my grandmother's", body: "The smell when it heats up — exactly the groundnut oil my grandmother pressed at home. Peanut aroma is strong and the colour is a proper golden. Idlis and dosas taste like childhood again.", verified: true },
    { id: "go2", author: "Suresh Babu", city: "Hyderabad", rating: 5, date: "2026-11-02", title: "Repeat order, second time", body: "Ordered the 2L pack after finishing my first litre in three weeks. Deep frying works beautifully — no foaming, no smell. Packing was tight, no leaks.", verified: true },
    { id: "go3", author: "Anitha Reddy", city: "Bengaluru", rating: 4, date: "2026-10-21", title: "Genuine oil, slightly pricey", body: "You can immediately tell this is not the refined supermarket stuff. My mother-in-law approved, which is the real review. One star less only because I wish the 5L was a little cheaper.", verified: true },
    { id: "go4", author: "Nagaraju M.", city: "Kadiri", rating: 5, date: "2026-09-30", title: "Our region's oil, done right", body: "I am from Anantapur district and know how our groundnut oil should smell. This is the real thing — they are clearly sourcing good lots. Solar drying shows in the taste.", verified: true },
  ],
  "coconut-oil": [
    { id: "co1", author: "Kavitha S.", city: "Chennai", rating: 5, date: "2026-11-22", title: "Hair AND kitchen", body: "I use it for hair on Sundays and for avial during the week. Solidifies slightly in winter, which is how pure coconut oil should behave. No sulphur smell at all.", verified: true },
    { id: "co2", author: "Meenakshi", city: "Vijayawada", rating: 4, date: "2026-10-29", title: "Very good for baby massage", body: "Paediatrician suggested cold-pressed coconut for my newborn's massage. Absorbs well, no rash. Would like a 500ml pack too — 1L is a lot for one purpose.", verified: true },
    { id: "co3", author: "Gopal Krishna", city: "Secunderabad", rating: 5, date: "2026-10-11", title: "Fresh batch smell", body: "The kurudi mix they mention is real — you get the slight sweetness of fresh coconut. Used it for payasam and the aroma carried the whole dish.", verified: true },
  ],
  "sunflower-oil": [
    { id: "so1", author: "Bhavani T.", city: "Warangal", rating: 5, date: "2026-11-05", title: "Light and clean", body: "Switched from a big-brand refined sunflower to this. No oily film feeling after cooking, and my father says his digestion feels better. Second bottle ordered.", verified: true },
    { id: "so2", author: "Vidya Rani", city: "Kurnool", rating: 4, date: "2026-09-26", title: "Good daily oil", body: "Mild taste, doesn't overpower pappu podi or upma. I still use groundnut for heavy frying, but this has become our everyday pan oil.", verified: true },
  ],
  "sesame-oil": [
    { id: "se1", author: "Ram Reddy", city: "Nellore", rating: 5, date: "2026-11-14", title: "Proper nallennu", body: "This is real sesame oil — the kind you smell from vadiyalu making. Deep amber, strong nutty scent. My wife makes nuvvula podi with it and the flavour is excellent.", verified: true },
    { id: "se2", author: "Deepika", city: "Pune", rating: 4, date: "2026-10-19", title: "Great for tempering", body: "A little goes a long way in tempering; the aroma fills the kitchen. Bottling is neat with an inner cap. Only wish delivery to Pune was faster!", verified: true },
    { id: "se3", author: "Chandrasekhar", city: "Guntur", rating: 5, date: "2026-09-12", title: "Authentic taste", body: "We have used store sesame oil that smelled of nothing. This one smells like the oil from our village press. Gapsa pickle came out perfect.", verified: true },
  ],
  "nuvupappu": [
    { id: "np1", author: "Jyothi K.", city: "Rajahmundry", rating: 5, date: "2026-11-08", title: "Happy to find this", body: "Nuvvula nune in wood press is hard to find in cities. Made laddus for Deepavali and the family noticed the difference immediately.", verified: true },
    { id: "np2", author: "Kiran Yadav", city: "Hyderabad", rating: 4, date: "2026-10-15", title: "Strong and fresh", body: "Very fresh pressing — you can tell by the smell when you open the cap. Good value in the 2L size for festival cooking.", verified: true },
  ],
  "safflower-oil": [
    { id: "sa1", author: "Padmavathi", city: "Anantapur", rating: 5, date: "2026-10-27", title: "Doctor recommended, family approved", body: "My cardiologist suggested cold-pressed safflower. This one is light, doesn't repeat on you, and tastes clean. Order arrived in three days.", verified: true },
    { id: "sa2", author: "Mahesh P.", city: "Chittoor", rating: 4, date: "2026-09-20", title: "Very light oil", body: "Almost neutral in taste. Good when you don't want the oil to dominate the dish. 5L price is fair for a cold-pressed oil.", verified: true },
  ],
  "castor-oil": [
    { id: "ca1", author: "Swapna L.", city: "Visakhapatnam", rating: 5, date: "2026-11-01", title: "Thick and golden", body: "Using it for hair oiling weekly. Right thickness, no additives smell — just plain pressed castor. Mixed with coconut oil and it's perfect for winter.", verified: true },
    { id: "ca2", author: "Ravi Teja", city: "Kakinada", rating: 4, date: "2026-10-06", title: "Good quality", body: "Mothers-in-law of the house certify it as genuine. The 1L bottle will last months since you only need a little each time.", verified: true },
  ],
  "mustard-oil": [
    { id: "mu1", author: "Srinivas Rao", city: "Bhavnagar", rating: 5, date: "2026-11-19", title: "Pungency is back", body: "The sharp kadhai pungency that refined mustard oils lost — this has it. Fish curry tasted like my Kolkata days. Will order the 5L next.", verified: true },
    { id: "mu2", author: "Prasanna", city: "Mysuru", rating: 4, date: "2026-10-13", title: "Strong and honest", body: "Strong oil, good for pickles. Wear gloves while mixing avakaya though — this one is potent! Bottle cap could seal tighter.", verified: true },
  ],
  "buffalo-ghee": [
    { id: "bg1", author: "Venkatesh G.", city: "Tirupathi", rating: 5, date: "2026-11-10", title: "Grainy like it should be", body: "Bilona ghee should be grainy and this one is exactly that. Buffalo ghee is richer — a spoon on hot rice with uppu and karam is a meal by itself.", verified: true },
    { id: "bg2", author: "Saritha M.", city: "Hyderabad", rating: 4, date: "2026-09-25", title: "Very rich", body: "Buffalo ghee is heavier than cow — perfect for halwa and for people who like strong ghee taste. Spreads grainy, melts slow. Authentic.", verified: true },
  ],
  "cow-ghee": [
    { id: "cg1", author: "Aparna J.", city: "Bengaluru", rating: 5, date: "2026-11-24", title: "The ghee my kids fight over", body: "Nutty aroma, golden colour, and the dalda-ghee debate ended in our house. Kids take one spoon straight every morning. That says everything.", verified: true },
    { id: "cg2", author: "Lokanadham", city: "Ongole", rating: 5, date: "2026-11-06", title: "Real bilona, not factory ghee", body: "I have milked cows at my uncle's farm — I know what hand-churned ghee smells like. This is that. The 250g jar is perfect for tasting before committing to 1kg.", verified: true },
    { id: "cg3", author: "Harika Y.", city: "Guntur", rating: 4, date: "2026-10-18", title: "Wonderful aroma, melts fast", body: "The smell when you open the jar is divine. Melts at slight warmth, which proves purity. Pricing is premium but the taste justifies a monthly 250g.", verified: true },
  ],
  "honey": [
    { id: "ho1", author: "Dr. Sanjana P.", city: "Hyderabad", rating: 5, date: "2026-11-21", title: "Finally raw honey", body: "Crystallised slightly at the bottom — exactly what unprocessed honey does. Not the syrupy golden stuff sold in supermarkets. My kids' cough syrup is now just this.", verified: true },
    { id: "ho2", author: "Bujji Naidu", city: "Narasaraopet", rating: 5, date: "2026-10-31", title: "Forest taste", body: "You can taste the floral mix — wild flowers from around Guntur as they say. Thick, pours slow, and does not drip-string like fake honey. Worth every rupee.", verified: true },
    { id: "ho3", author: "Ramesh Chandra", city: "Vizag", rating: 4, date: "2026-09-15", title: "Very good, small jar wish", body: "Genuine raw honey — the foam layer on top is natural. Only request: please introduce a 500g jar; 250g finishes fast in our house.", verified: true },
  ],
  "jaggery-powder": [
    { id: "ja1", author: "Kalyani D.", city: "Kadapa", rating: 5, date: "2026-11-16", title: "No chemicals — you can tell", body: "Colour is natural dark, not the bright yellow chemical jaggery in shops. Dissolves completely in tea, no residue at the bottom. We stopped white sugar at home because of this.", verified: true },
    { id: "ja2", author: "Praveen K.", city: "Hyderabad", rating: 4, date: "2026-10-22", title: "Great in coffee", body: "One spoon in filter coffee and I don't miss sugar. Slight cane smell when you open, which is honest. Clumps a bit in humidity — keep it sealed.", verified: true },
  ],
  "coconut-powder": [
    { id: "cp1", author: "Gouri S.", city: "Eluru", rating: 4, date: "2026-11-05", title: "Fresh and fine", body: "Soft, white, and actually smells of coconut — the freshness surprised me. Used it for coconut chutney in a hurry and it worked well. Not a full fresh-coconut replacement for sweets, but great for everyday.", verified: true },
    { id: "cp2", author: "Naresh V.", city: "Hyderabad", rating: 5, date: "2026-10-09", title: "Kitchen time-saver", body: "Weekday curries got easier — soak in warm water for ten minutes and it fluffs up. No browning edges like the store packets we used before.", verified: true },
  ],
};

// ---- Cross-sell: "People also bought together" (complementary items) ----
export const ALSO_BOUGHT: Record<string, string[]> = {
  "groundnut-oil": ["cow-ghee", "jaggery-powder", "honey"],
  "coconut-oil": ["coconut-powder", "cow-ghee", "groundnut-oil"],
  "sunflower-oil": ["groundnut-oil", "jaggery-powder", "coconut-powder"],
  "sesame-oil": ["jaggery-powder", "cow-ghee", "groundnut-oil"],
  "nuvupappu": ["sesame-oil", "jaggery-powder", "honey"],
  "safflower-oil": ["groundnut-oil", "honey", "coconut-powder"],
  "castor-oil": ["coconut-oil", "honey", "sesame-oil"],
  "mustard-oil": ["sesame-oil", "jaggery-powder", "cow-ghee"],
  "buffalo-ghee": ["cow-ghee", "honey", "groundnut-oil"],
  "cow-ghee": ["honey", "groundnut-oil", "jaggery-powder"],
  "honey": ["cow-ghee", "jaggery-powder", "sesame-oil"],
  "jaggery-powder": ["honey", "groundnut-oil", "cow-ghee"],
  "coconut-powder": ["coconut-oil", "jaggery-powder", "groundnut-oil"],
};

// ---- Bundled packs: curated combos at a bundle discount ----
export type Bundle = {
  id: string;
  image?: string;
  name: string;
  blurb: string;
  badge?: string;
  discountPct: number;
  items: { slug: string; packId: string }[];
};

export const BUNDLES: Bundle[] = [
  {
    id: "everyday-trio",
    image: "/bundles/everyday-trio.png",
    name: "Everyday Kitchen Trio",
    blurb: "The daily-cooking set — frying oil, pan oil and a natural sweetener for your tea.",
    badge: "Most loved",
    discountPct: 8,
    items: [
      { slug: "groundnut-oil", packId: "1l" },
      { slug: "sunflower-oil", packId: "1l" },
      { slug: "jaggery-powder", packId: "500g" },
    ],
  },
  {
    id: "grandmother-pack",
    image: "/bundles/grandmother-pack.png",
    name: "Grandmother's Ritual Pack",
    blurb: "Morning ritual in one box — cow ghee, raw honey and wood-pressed sesame oil.",
    badge: "Best value",
    discountPct: 12,
    items: [
      { slug: "cow-ghee", packId: "250g" },
      { slug: "honey", packId: "250g" },
      { slug: "sesame-oil", packId: "1l" },
    ],
  },
  {
    id: "hair-ritual-duo",
    name: "Hair & Skin Ritual Duo",
    blurb: "The Sunday oil-bath pair — pure pressed castor and aromatic coconut oil.",
    badge: "Ritual favourite",
    discountPct: 10,
    items: [
      { slug: "castor-oil", packId: "1l" },
      { slug: "coconut-oil", packId: "1l" },
    ],
  },
  {
    id: "festival-sweets-kit",
    image: "/bundles/festival-sweets-kit.png",
    name: "Festival Sweets Kit",
    blurb: "Ariselu, laddus and ghee-lit sweets — nuvupappu oil, jaggery and bilona cow ghee.",
    badge: "Festive pick",
    discountPct: 12,
    items: [
      { slug: "nuvupappu", packId: "1l" },
      { slug: "jaggery-powder", packId: "500g" },
      { slug: "cow-ghee", packId: "250g" },
    ],
  },
  {
    id: "winter-wellness-set",
    name: "Winter Wellness Set",
    blurb: "Deepavali-to-Sankranti care — warming sesame massage oil, buffalo ghee and raw honey.",
    discountPct: 10,
    items: [
      { slug: "sesame-oil", packId: "1l" },
      { slug: "buffalo-ghee", packId: "250g" },
      { slug: "honey", packId: "250g" },
    ],
  },
  {
    id: "wood-press-duo",
    name: "Wood-Press Duo",
    blurb: "Hyderabad's household staples — pungent black mustard and pure pressed castor.",
    discountPct: 10,
    items: [
      { slug: "mustard-oil", packId: "1l" },
      { slug: "castor-oil", packId: "1l" },
    ],
  },
  {
    id: "family-feast-box",
    name: "Family Feast Box",
    blurb: "Festival cooking covered — coconut oil, buffalo ghee, honey and desiccated coconut.",
    discountPct: 10,
    items: [
      { slug: "coconut-oil", packId: "1l" },
      { slug: "buffalo-ghee", packId: "250g" },
      { slug: "honey", packId: "250g" },
      { slug: "coconut-powder", packId: "500g" },
    ],
  },
  {
    id: "ganuga-family-box",
    image: "/bundles/ganuga-family-box.png",
    name: "The Ganuga Family Box",
    blurb: "The whole village press in one box — two oils, ghee, honey and jaggery.",
    badge: "Biggest saving",
    discountPct: 12,
    items: [
      { slug: "groundnut-oil", packId: "1l" },
      { slug: "coconut-oil", packId: "1l" },
      { slug: "cow-ghee", packId: "250g" },
      { slug: "honey", packId: "250g" },
      { slug: "jaggery-powder", packId: "500g" },
    ],
  },
];

// ---- Stock urgency hints (units left; absent = healthy stock) ----
export const LOW_STOCK: Record<string, number> = {
  "coconut-oil": 3,
  "cow-ghee": 5,
  "honey": 8,
  "groundnut-oil": 9,
};

// ---- Helpers ----

export const itemFor = (slug: string): (CatalogItem & { id: string }) | undefined => {
  const c = CATALOG.find((x) => x.slug === slug);
  // carry id=slug so cart items always have a productId the backend can
  // resolve (the order API matches by id OR slug)
  return c ? { ...c, id: c.slug } : undefined;
};

export const packOf = (slug: string, packId: string) =>
  itemFor(slug)?.packs.find((p) => p.id === packId);

export type RatingSummary = { avg: number; count: number; dist: number[] };

/** Compute avg/count/distribution from any review list. */
export function summarize(reviews: Review[]): RatingSummary {
  const count = reviews.length;
  if (count === 0) return { avg: 0, count: 0, dist: [0, 0, 0, 0, 0] };
  const dist = [0, 0, 0, 0, 0];
  let sum = 0;
  for (const r of reviews) {
    sum += r.rating;
    dist[r.rating - 1] += 1;
  }
  return { avg: Math.round((sum / count) * 10) / 10, count, dist };
}

export function ratingFor(
  slug: string,
  extra: Review[] = []
): RatingSummary {
  return summarize([...(REVIEW_SEEDS[slug] ?? []), ...extra]);
}

export const similarFor = (slug: string): CatalogItem[] => {
  const me = itemFor(slug);
  if (!me) return [];
  return CATALOG.filter(
    (c) => c.slug !== slug && c.category === me.category
  ).slice(0, 4);
};

export const alsoBoughtFor = (slug: string): CatalogItem[] =>
  (ALSO_BOUGHT[slug] ?? []).map(itemFor).filter(Boolean) as CatalogItem[];

export function bundlePrice(b: Bundle) {
  let total = 0;
  const lines = b.items.map(({ slug, packId }) => {
    const item = itemFor(slug);
    const pack = item?.packs.find((p) => p.id === packId);
    total += pack?.price ?? 0;
    return { item, pack };
  });
  const price = Math.round((total * (100 - b.discountPct)) / 100);
  return { lines, total, price, save: total - price };
}

// Overall store rating across seeded reviews — used in ticker/hero badges.
export const STORE_RATING = (() => {
  let sum = 0;
  let count = 0;
  for (const slug of Object.keys(REVIEW_SEEDS)) {
    for (const r of REVIEW_SEEDS[slug]) {
      sum += r.rating;
      count += 1;
    }
  }
  return { avg: Math.round((sum / count) * 10) / 10, count };
})();

// Coupons accepted at checkout.
export const COUPONS: Record<
  string,
  { code: string; label: string; minSubtotal: number; kind: "flat" | "pct"; value: number }
> = {
  WELCOME50: {
    code: "WELCOME50",
    label: "Flat ₹50 off your first order",
    minSubtotal: 499,
    kind: "flat",
    value: 50,
  },
  FESTIVE10: {
    code: "FESTIVE10",
    label: "10% off orders above ₹1,999",
    minSubtotal: 1999,
    kind: "pct",
    value: 10,
  },
};
