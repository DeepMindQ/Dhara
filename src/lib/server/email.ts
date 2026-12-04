// Transactional email (Section 6): Resend delivery, DB-backed configurable
// templates with {{var}} substitution, and an outbox log (EmailLog) for QA.
// Without RESEND_API_KEY (local dev) sends are logged and marked "skipped"
// instead of failing the calling workflow.
import { db } from "@/lib/db";
import { env } from "@/lib/env";

export type TemplateKey =
  | "otp"
  | "password_reset"
  | "order_confirmed"
  | "payment_confirmed"
  | "dispatched"
  | "delivered"
  | "cancelled"
  | "refund_processed"
  | "return_update"
  | "recall_notice"
  | "account_security";

export type EmailTemplateDef = {
  key: TemplateKey;
  name: string;
  subject: string;
  body: string;
};

/** Escape user-provided values before HTML substitution. */
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c)
  );

const shell = (title: string, bodyHtml: string, footerNote?: string) => `
<div style="font-family:Segoe UI,Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto;color:#1c1917">
  <div style="background:#1c1917;border-radius:12px 12px 0 0;padding:20px 24px">
    <span style="color:#f5f0e6;font-size:20px;font-weight:700;letter-spacing:.08em">DHARA NATURALS</span>
    <div style="color:#b8a98a;font-size:12px;margin-top:2px">Rooted in purity</div>
  </div>
  <div style="border:1px solid #e7e1d5;border-top:none;border-radius:0 0 12px 12px;padding:24px">
    <h2 style="margin:0 0 12px;font-size:17px;color:#292524">${title}</h2>
    <div style="font-size:14px;line-height:1.65;color:#44403c">${bodyHtml}</div>
    ${
      footerNote
        ? `<div style="margin-top:18px;padding-top:14px;border-top:1px solid #e7e1d5;font-size:12px;color:#78716c">${footerNote}</div>`
        : ""
    }
  </div>
</div>`;

const footer = "Dhara Naturals · farm-direct wood-pressed oils & bilona ghee · dharanatural.com";

export const DEFAULT_EMAIL_TEMPLATES: EmailTemplateDef[] = [
  {
    key: "otp",
    name: "OTP — sign-in / verification code",
    subject: "Your Dhara Naturals code: {{code}}",
    body: shell(
      "Your verification code",
      `<p>Hello {{name}},</p>
       <p>Your one-time code is <b style="font-size:20px;letter-spacing:.15em">{{code}}</b></p>
       <p>It expires in {{minutes}} minutes. If you did not request it, you can safely ignore this email.</p>`
    ),
  },
  {
    key: "password_reset",
    name: "Password reset",
    subject: "Reset your Dhara Naturals password",
    body: shell(
      "Reset your password",
      `<p>Hello {{name}},</p>
       <p>Your password reset code is <b style="font-size:20px;letter-spacing:.15em">{{code}}</b></p>
       <p>It expires in {{minutes}} minutes and can be used only once.</p>`
    ),
  },
  {
    key: "order_confirmed",
    name: "Order confirmation",
    subject: "Order {{orderNo}} confirmed — thank you!",
    body: shell(
      "Order confirmed",
      `<p>Hello {{name}},</p>
       <p>Your order <b>{{orderNo}}</b> for <b>{{total}}</b> is confirmed.</p>
       <p>Items: {{items}}</p>
       <p>Expected delivery: <b>{{eta}}</b></p>
       <p>Track the order any time from your account dashboard.</p>`
    ),
  },
  {
    key: "payment_confirmed",
    name: "Payment confirmation",
    subject: "Payment received for order {{orderNo}}",
    body: shell(
      "Payment received",
      `<p>Hello {{name}},</p>
       <p>We received your payment of <b>{{total}}</b> for order <b>{{orderNo}}</b>.</p>
       <p>Your tax invoice {{invoiceNo}} is available in your account dashboard. Expected delivery: <b>{{eta}}</b>.</p>`
    ),
  },
  {
    key: "dispatched",
    name: "Dispatch / shipment",
    subject: "Order {{orderNo}} shipped — track {{tracking}}",
    body: shell(
      "Your order is on its way",
      `<p>Hello {{name}},</p>
       <p>Order <b>{{orderNo}}</b> has been shipped via {{courier}}.</p>
       <p>Tracking number: <b>{{tracking}}</b></p>
       <p>Expected delivery: <b>{{eta}}</b></p>`
    ),
  },
  {
    key: "delivered",
    name: "Delivery confirmation",
    subject: "Order {{orderNo}} delivered — enjoy!",
    body: shell(
      "Delivered",
      `<p>Hello {{name}},</p>
       <p>Order <b>{{orderNo}}</b> has been delivered. If anything is not right, start a return or replacement within {{window}} days from your dashboard.</p>`
    ),
  },
  {
    key: "cancelled",
    name: "Cancellation",
    subject: "Order {{orderNo}} cancelled",
    body: shell(
      "Order cancelled",
      `<p>Hello {{name}},</p>
       <p>Order <b>{{orderNo}}</b> has been cancelled{{reason}}.</p>
       {{refundNote}}`
    ),
  },
  {
    key: "refund_processed",
    name: "Refund processed",
    subject: "Refund of {{amount}} for order {{orderNo}}",
    body: shell(
      "Refund on the way",
      `<p>Hello {{name}},</p>
       <p>A refund of <b>{{amount}}</b> for order <b>{{orderNo}}</b> has been {{status}}.</p>
       <p>Reference: {{reference}}</p>
       <p>Bank credits typically take 3–5 business days.</p>`
    ),
  },
  {
    key: "return_update",
    name: "Return / replacement update",
    subject: "Return {{returnNo}} — {{status}}",
    body: shell(
      "Return update",
      `<p>Hello {{name}},</p>
       <p>Your {{type}} request <b>{{returnNo}}</b> is now <b>{{status}}</b>.</p>
       <p>{{note}}</p>`
    ),
  },
  {
    key: "recall_notice",
    name: "Product recall notice",
    subject: "Important: recall notice for {{productName}} (batch {{batchCode}})",
    body: shell(
      "Product recall — action needed",
      `<p>Hello {{name}},</p>
       <p>We are recalling batch <b>{{batchCode}}</b> of <b>{{productName}}</b> out of an abundance of caution{{reason}}.</p>
       <p>Your order <b>{{orderNo}}</b> may include this batch. Please stop using the product and contact {{supportEmail}} — we will arrange a free replacement or full refund.</p>`,
      "This notice is part of our batch-level traceability commitment."
    ),
  },
  {
    key: "account_security",
    name: "Account security alert",
    subject: "Security alert on your Dhara Naturals account",
    body: shell(
      "Account security",
      `<p>Hello {{name}},</p>
       <p>{{event}}</p>
       <p>If this wasn't you, reset your password immediately or contact {{supportEmail}}.</p>`
    ),
  },
];

export const templateByKey = (key: string) =>
  DEFAULT_EMAIL_TEMPLATES.find((t) => t.key === key);

/** Renders {{var}} substitution with HTML-escaped values. */
export function renderTemplate(html: string, vars: Record<string, string | number>) {
  return html.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, name: string) => {
    const v = vars[name];
    return v === undefined ? "" : esc(String(v));
  });
}

type SendResult = { ok: boolean; skipped?: boolean; error?: string; providerId?: string };

/**
 * Sends a transactional email using the DB-stored template (falling back to
 * the built-in default). All values are recorded in EmailLog for QA.
 */
export async function sendTemplateEmail(
  to: string | null | undefined,
  key: TemplateKey,
  vars: Record<string, string | number>
): Promise<SendResult> {
  if (!to) return { ok: false, skipped: true, error: "no recipient" };
  try {
    let def = templateByKey(key);
    const row = await db.emailTemplate.findUnique({ where: { key } });
    if (row && row.active) def = { key, name: row.name, subject: row.subject, body: row.body };
    if (!def) return { ok: false, error: `unknown template ${key}` };

    const subject = renderTemplate(def.subject, vars).replace(/\s+/g, " ").trim();
    const html = renderTemplate(def.body, vars);
    const sensitive = key === "otp" || key === "password_reset";
    const loggedSubject = sensitive ? "[verification message redacted]" : subject;
    const loggedVars = sensitive ? "{}" : JSON.stringify(vars);

    let result: SendResult = { ok: false, skipped: true };
    if (env.emailEnabled) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          authorization: `Bearer ${env.RESEND_API_KEY}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ from: env.emailFrom, to: [to], subject, html }),
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        const body = (await res.json().catch(() => ({}))) as { id?: string };
        result = { ok: true, providerId: body.id };
      } else {
        result = { ok: false, error: `Email provider returned ${res.status}` };
      }
    } else {
      console.log(`[email:skipped] ${key}`);
    }

    await db.emailLog
      .create({
        data: {
          toEmail: to,
          templateKey: key,
          subject: loggedSubject,
          status: result.ok ? "sent" : result.skipped ? "skipped" : "failed",
          providerId: result.providerId ?? null,
          error: result.error ?? null,
          vars: loggedVars,
        },
      })
      .catch(() => undefined);
    return result;
  } catch (e) {
    console.error("sendTemplateEmail failed", e);
    return { ok: false, error: String(e) };
  }
}
