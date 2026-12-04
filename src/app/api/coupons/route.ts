// Coupon validation for the checkout UI (server mode).
import { json, guarded } from "@/lib/server/auth";
import { validateCoupon } from "@/lib/server/orders";
import {validMoney} from "@/lib/money";

export async function GET(req: Request) {
  return guarded(async () => {
    const url = new URL(req.url);
    const code = url.searchParams.get("code")?.trim().toUpperCase() ?? "";
    const subtotal = Number(url.searchParams.get("subtotal") ?? 0);
    if (!validMoney(subtotal)) return json({valid:false,error:"Invalid subtotal"},400);
    if (!code) return json({ valid: false, error: "Enter a code" });
    const result = await validateCoupon(code, subtotal);
    if (!result.ok) return json({ valid: false, error: result.error });
    return json({ valid: true, discount: result.discount, code });
  });
}
