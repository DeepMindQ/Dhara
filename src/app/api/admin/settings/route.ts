// System settings (Section 2): company information, GSTIN, shipping and
// business policies. Super Admin only.
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { getSettings, saveSettings, SettingsConflict, type StoreSettings } from "@/lib/server/settings";
import {measurementPattern} from "@/lib/analytics-policy";
import {verificationPattern} from "@/lib/search-settings";
import { z } from "zod";
import {validDeliveryPolicy} from "@/lib/server/serviceability";

export async function GET() {
  return guarded(async () => {
    await requireRole("settings", "view");
    return json({ settings: await getSettings() });
  });
}

const schema = z.object({
  analyticsEnabled:z.boolean().optional(),
  analyticsMeasurementId:z.string().trim().refine(v=>v===""||measurementPattern.test(v)).optional(),
  merchantFeedApproved:z.boolean().optional(),
  searchTitle:z.string().trim().max(120).optional(),
  searchDescription:z.string().trim().max(320).optional(),
  googleVerification:z.string().trim().regex(verificationPattern).optional(),
  bingVerification:z.string().trim().regex(verificationPattern).optional(),
  companyName: z.string().trim().min(2).max(80).optional(),
  companyAddress: z.string().trim().min(2).max(200).optional(),
  storeHours:z.string().trim().max(160).optional(),
  companyPhone: z.string().trim().max(20).optional(),
  companyEmail: z.string().trim().email().optional(),
  dispatchAddress:z.string().trim().max(300).optional(),
  dispatchPhone:z.string().trim().max(20).optional(),
  gstin: z.string().trim().max(20).optional(),
  cin: z.string().trim().max(30).optional(),
  fssai: z.string().trim().regex(/^(?:\d{14})?$/,"Enter a 14-digit FSSAI licence number").optional(),
  freeShippingThreshold: z.number().int().min(0).max(100000).optional(),
  shippingFee: z.number().int().min(0).max(1000).optional(),
  codEnabled: z.boolean().optional(),
  deliveryPinPrefixes: z.string().trim().max(4000).refine(validDeliveryPolicy,"Choose a delivery coverage mode or enter comma-separated PIN prefixes (3–6 digits)").optional(),
  deliverySlaDays: z.number().int().min(1).max(30).optional(),
  returnWindowDays: z.number().int().min(1).max(30).optional(),
  minShelfLifeDays: z.number().int().min(0).max(365).optional(),
  supportEmail: z.string().trim().email().optional(),
  whatsappNumber: z.string().trim().max(15).optional(),
  policies: z
    .object({
      privacy: z.string().trim().max(5000).optional(),
      terms: z.string().trim().max(5000).optional(),
      shipping: z.string().trim().max(5000).optional(),
      cancellation: z.string().trim().max(5000).optional(),
      refund: z.string().trim().max(5000).optional(),
      returns: z.string().trim().max(5000).optional(),
    })
    .optional(),
});

export async function PATCH(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("settings", "manage");
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    const expected = body?.expected;
    if(expected!==undefined && (!expected || typeof expected!=="object" || Array.isArray(expected))) return json({error:"Invalid settings baseline"},400);
    if (!parsed.success) return json({ error: "Check the settings values" }, 400);
    try {
      const after = await saveSettings(parsed.data as Partial<StoreSettings>, actor, expected);
      return json({ settings: after });
    } catch(error) {
      if(error instanceof SettingsConflict) return json({error:"Settings changed since loading. Reload settings and review your edits before saving."},409);
      throw error;
    }
  });
}
