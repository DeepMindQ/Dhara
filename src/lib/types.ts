export type Pack = {
  id: string;
  label: string;
  sub: string;
  price: number;
  perUnit: string;
  save?: number;
  /** Live FEFO-eligible batch stock (injected in server mode). */
  stock?: number;
};

export type Specs = {
  method: string;
  temp: string;
  smokePoint?: string;
  bestFor: string;
  settling?: string;
  shelfLife: string;
  note?: string;
};

export type Product = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  category: string;
  material: string | null;
  source: string | null;
  image: string;
  gallery?:string[];
  categoryLabel?:string;
  categoryOrder?:number;
  unit: string;
  featured: boolean;
  sortOrder: number;
  packs: Pack[];
  specs?: Specs;
  // Food-label compliance (FSSAI labelling rules)
  ingredients?: string;
  allergens?: string;
  storageNote?: string;
  netQty?: string;
  hsnCode?: string;
  fssaiLicence?: string;
};

export type CartItem = {
  maxQty?:number; // client-side convenience; server revalidates stock and component limits
  key: string; // `${productId}:${packId}`
  productId: string;
  slug: string;
  name: string;
  image: string;
  packId: string;
  packLabel: string;
  packSub: string;
  unitPrice: number;
  qty: number;
};

export type CheckoutPayload = {
  customerName: string;
  phone: string;
  email?: string;
  address: string;
  city: string;
  pincode: string;
  notes?: string;
  paymentMethod: "cod" | "upi" | "razorpay";
  items: {
    productId: string;
    name: string;
    packLabel: string;
    unitPrice: number;
    qty: number;
  }[];
};
