// System settings (company info, GSTIN, shipping, policies) stored in the
// Setting table as JSON. All values editable from the admin Settings module.
import { db } from "@/lib/db";

export type StoreSettings = {
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  gstin: string; // empty until the owner fills it — invoices adapt
  cin: string;
  fssai: string;
  freeShippingThreshold: number; // paise-free: rupees
  shippingFee: number;
  codEnabled: boolean;
  deliverySlaDays: number;
  returnWindowDays: number;
  supportEmail: string;
  whatsappNumber: string;
  policies: { returns: string; shipping: string; privacy: string };
};

const KEY = "store";

export const DEFAULT_SETTINGS: StoreSettings = {
  companyName: "Dhara Naturals",
  companyAddress: "Farm-direct · Andhra Pradesh & Telangana, India",
  companyPhone: "+91 90000 00000",
  companyEmail: "care@dharanaturals.in",
  gstin: "",
  cin: "",
  fssai: "",
  freeShippingThreshold: 999,
  shippingFee: 59,
  codEnabled: true,
  deliverySlaDays: 5,
  returnWindowDays: 7,
  supportEmail: "care@dharanaturals.in",
  whatsappNumber: "919000000000",
  policies: {
    returns:
      "Unopened products can be returned within 7 days of delivery. Sealed oils and ghee are replaced or refunded once the courier accepts the return pickup.",
    shipping:
      "Orders above ₹999 ship free. Below that, a flat ₹59 delivery charge applies. Delivery takes 3–5 days to most PIN codes in South India.",
    privacy:
      "We store only what we need to deliver your order: name, contact and delivery address. We never sell customer data.",
  },
};

export async function getSettings(): Promise<StoreSettings> {
  const row = await db.setting.findUnique({ where: { key: KEY } });
  if (!row) return DEFAULT_SETTINGS;
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(row.value) as Partial<StoreSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(patch: Partial<StoreSettings>): Promise<StoreSettings> {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await db.setting.upsert({
    where: { key: KEY },
    update: { value: JSON.stringify(next) },
    create: { key: KEY, value: JSON.stringify(next) },
  });
  return next;
}
