// System settings (company info, GSTIN, shipping, policies) stored in the
// Setting table as JSON. All values editable from the admin Settings module.
import {DEFAULT_SEARCH} from "@/lib/search-settings";
import { db } from "@/lib/db";
import type { SessionUser } from "./auth";
import {STORE_IDENTITY,replaceLegacyContact} from "@/lib/store-identity";

export type StoreSettings = {
  analyticsEnabled:boolean;
  analyticsMeasurementId:string;
  searchTitle: string;
  searchDescription: string;
  googleVerification: string;
  bingVerification: string;
  merchantFeedApproved: boolean;
  companyName: string;
  companyAddress: string;
  storeHours: string;
  companyPhone: string;
  companyEmail: string;
  dispatchAddress: string;
  dispatchPhone: string;
  gstin: string; // empty until the owner fills it — invoices adapt
  cin: string;
  fssai: string;
  freeShippingThreshold: number; // paise-free: rupees
  shippingFee: number;
  codEnabled: boolean;
  deliveryPinPrefixes: string;
  deliverySlaDays: number;
  returnWindowDays: number;
  minShelfLifeDays: number; // only batches with at least this much shelf life are sold
  supportEmail: string;
  whatsappNumber: string;
  policies: {
    returns: string;
    shipping: string;
    privacy: string;
    terms: string;
    cancellation: string;
    refund: string;
  };
};

const KEY = "store";

export const DEFAULT_SETTINGS: StoreSettings = {
  ...DEFAULT_SEARCH,
  analyticsEnabled:false,
  analyticsMeasurementId:"",
  merchantFeedApproved: false,
  companyName: "Dhara Naturals",
  companyAddress: STORE_IDENTITY.companyAddress,
  storeHours: STORE_IDENTITY.storeHours,
  companyPhone: STORE_IDENTITY.companyPhone,
  companyEmail: "care@dharanaturals.in",
  dispatchAddress: "",
  dispatchPhone: "",
  gstin: STORE_IDENTITY.gstin,
  cin: "",
  fssai: STORE_IDENTITY.fssai,
  freeShippingThreshold: 999,
  shippingFee: 59,
  codEnabled: true,
  deliveryPinPrefixes: "",
  deliverySlaDays: 5,
  returnWindowDays: 7,
  minShelfLifeDays: 14,
  supportEmail: "care@dharanatural.com",
  whatsappNumber: STORE_IDENTITY.whatsappNumber,
  policies: {
    returns:
      "Unopened, sealed products can be returned within 7 days of delivery. Because our oils, ghee, honey and jaggery are food items, opened packs cannot be accepted back. To start a return, open your account dashboard, choose the order and select Return or Replace — photographs of the sealed pack help us process requests faster. Once the courier collects the return, a replacement is dispatched or a refund is initiated to your original payment method.",
    shipping:
      "Orders above ₹999 ship free anywhere in India; below that a flat ₹59 delivery charge applies. Dispatch happens within 1–2 business days from our facility and delivery takes 3–5 business days to most PIN codes. Every parcel carries a trackable consignment number which is shared by email and appears in your account dashboard. Perishable food items are packed in food-grade, leak-proof packaging and cannot be re-attempted more than twice by the courier.",
    privacy:
      "We collect only the information needed to fulfil your order: name, email, phone, delivery address and order history. Payment details are processed by our payment gateway (Razorpay) — we never store card numbers, UPI PINs or bank credentials on our servers. We never sell, rent or share customer data with third parties beyond what is required to deliver your order (courier partner, payment gateway) or what the law requires. You may request export or deletion of your account data at any time from your account dashboard; deletion requests are actioned within 30 days.",
    terms:
      "By placing an order on this website you confirm that the details you provide are accurate and that you are at least 18 years of age. All products are natural, small-batch foods; slight variations in colour, aroma and sedimentation between batches are normal and expected. Prices are inclusive of GST where applicable. We may cancel an order (with full refund) if the delivery address is outside our serviceable PIN codes or if a product has been recalled for quality reasons. These terms are governed by Indian law; disputes are subject to the exclusive jurisdiction of Indian courts.",
    cancellation:
      "You can cancel an order free of charge any time before it is dispatched — from your account dashboard or by writing to our support email. Once a parcel ships, cancellation is no longer possible; you may instead refuse delivery or initiate a return after it arrives. Prepaid orders cancelled before dispatch are refunded in full to the original payment method within 3–5 business days.",
    refund:
      "Refunds are always issued to the original payment method. For prepaid (Razorpay) orders the gateway processes the refund after our approval and banks typically credit it in 3–5 business days; the reference number appears in your account dashboard. For Cash-on-Delivery orders we refund via UPI or bank transfer to the account you share with support. Partial refunds are supported for multi-item orders when only part of the order is returned. Shipping charges are refunded when the cancellation is our fault (damaged, wrong or missing items).",
  },
};

export async function getSettings(client:Pick<typeof db,"setting">=db): Promise<StoreSettings> {
  const row = await client.setting.findUnique({ where: { key: KEY } });
  if (!row) return DEFAULT_SETTINGS;
  try {
    const stored={ ...DEFAULT_SETTINGS, ...(JSON.parse(row.value) as Partial<StoreSettings>) };
    return {...stored,...replaceLegacyContact(stored)};
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export class SettingsConflict extends Error {}

export async function saveSettings(patch: Partial<StoreSettings>, actor?: SessionUser, expected?: Partial<StoreSettings>): Promise<StoreSettings> {
  return db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"dhara-store-settings"}))`;
    const current = await getSettings(tx);
    if(expected) {
      for(const key of Object.keys(patch) as (keyof StoreSettings)[]) {
        if(key==="policies") {
          for(const policy of Object.keys(patch.policies??{}) as (keyof StoreSettings["policies"])[]) {
            if(current.policies[policy]!==expected.policies?.[policy]) throw new SettingsConflict("Settings changed since loading");
          }
        } else if(current[key]!==expected[key]) throw new SettingsConflict("Settings changed since loading");
      }
    }
    const next = { ...current, ...patch, policies: { ...current.policies, ...patch.policies } };
    await tx.setting.upsert({
      where: { key: KEY },
      update: { value: JSON.stringify(next) },
      create: { key: KEY, value: JSON.stringify(next) },
    });
    if (actor) await tx.auditLog.create({ data: {
      actorId: actor.id, actorName: actor.name, actorRole: actor.role,
      action: "settings.update", entity: "settings", entityId: "store",
      before: JSON.stringify({ ...current, policies: "..." }),
      after: JSON.stringify({ ...next, policies: "..." }),
    } });
    return next;
  });
}
