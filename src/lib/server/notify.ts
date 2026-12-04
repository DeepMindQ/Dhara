// In-app notifications for buyer lifecycle events (Section 1). Every order
// event — confirmation, shipment, delivery, cancellation, refund — writes a
// notification row; an email/SMS/WhatsApp provider can be wired into
// `deliver` later without touching call sites.
import { db } from "@/lib/db";

type NotifyType =
  | "order"
  | "shipment"
  | "delivery"
  | "cancellation"
  | "refund"
  | "return"
  | "account"
  | "ticket"
  | "system" | "recall";

export async function notify(
  userId: string | null | undefined,
  type: NotifyType,
  title: string,
  body: string,
  link?: string
): Promise<void> {
  if (!userId) return; // guest checkout has no dashboard to notify
  try {
    await db.notification.create({
      data: { userId, type, title, body, link: link ?? null },
    });
  } catch (e) {
    console.error("notify failed", e);
  }
  // delivery hook: email / SMS / WhatsApp provider integration point
}
