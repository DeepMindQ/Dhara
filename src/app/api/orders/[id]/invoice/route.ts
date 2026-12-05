// Tax invoice (Section 1/2): printable HTML rendered server-side from the
// order + settings. ?credit=<refundId> renders a credit note for that
// refund instead. Print → PDF from the browser (or any html→pdf service).
import { db } from "@/lib/db";
import { json, guarded, getSessionUser } from "@/lib/server/auth";
import { getSettings } from "@/lib/server/settings";
import { can } from "@/lib/server/roles";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const rupees = (n: number) =>
  `₹${n.toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}`;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    const { id } = await params;
    const user = await getSessionUser();
    if (!user) return json({error:"Sign in required"},401);
    const isStaff = can(user.role,"orders","view",user.staffAccess);
    const order = await db.order.findFirst({
      where: { OR: [{ id }, { orderNo: id }, { invoiceNo: id }] },
      include: { items: true, payments: true, refunds: true },
    });
    if (!order) return json({ error: "Order not found" }, 404);
    if (!isStaff && order.userId !== user?.id)
      return json({ error: "Not your invoice" }, 403);

    const s = await getSettings();
    const creditId = new URL(req.url).searchParams.get("credit");
    const refund = creditId ? order.refunds.find((r) => r.id === creditId && r.status==="completed") : null;
    if (creditId && !refund) return json({error:"Completed refund not found"},404);
    if (!creditId && (!order.invoiceNo || ["payment_pending","payment_failed","cancelled"].includes(order.status))) return json({error:"Invoice not available for this order"},409);

    const money=order.financialSnapshot?JSON.parse(order.financialSnapshot):null;
    const bundleEvidence=Array.isArray(money?.bundles)?money.bundles:money?.bundle?[money.bundle]:[];
    const bundleSummary=bundleEvidence.map((b:{plan:{name:string};quantity:number;netPaise:number})=>`<div>${esc(b.plan.name)} × ${b.quantity} — ${rupees(b.netPaise/100)}</div>`).join("");
    const promotionSummary=(Array.isArray(money?.promotions)?money.promotions:[]).map((p:{name:string;discountPaise:number})=>`<div>${esc(p.name)} — ${rupees(p.discountPaise/100)}</div>`).join("");
    const title = refund ? "REFUND RECEIPT" : "ORDER INVOICE";
    const docNo = refund ? refund.refundNo : order.invoiceNo ?? order.orderNo;

    const rows = order.items
      .map(
        (i) => `<tr>
          <td>${esc(i.name)}<div class="muted">${esc(i.packLabel)}${i.sku ? ` · SKU ${esc(i.sku)}` : ""}</div></td>
          <td class="r">${i.qty}</td>
          <td class="r">${rupees(i.unitPrice)}</td>
          <td class="r">${rupees(i.lineTotal)}</td>
        </tr>`
      )
      .join("");

    const paid = order.payments.find((p) => p.status === "success");
    const paymentLabel =
      order.paymentMethod === "cod"
        ? "Cash on delivery"
        : order.paymentMethod === "upi"
          ? "UPI on delivery"
          : paid?.gatewayPaymentId
            ? `Razorpay · ${paid.gatewayPaymentId}`
            : "Razorpay";

    const html = `<!doctype html><html><head><meta charset="utf-8">
<title>${esc(title)} ${esc(docNo)}</title>
<style>
  body { font: 14px/1.5 Georgia, 'Times New Roman', serif; color: #24211c; margin: 40px auto; max-width: 720px; }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #2f5233; padding-bottom: 14px; }
  .brand { font-size: 26px; font-weight: bold; color: #2f5233; letter-spacing: .5px; }
  .muted { color: #7a746a; font-size: 12px; }
  h2 { font-size: 18px; margin: 18px 0 4px; color: #2f5233; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th { text-align: left; background: #f1ede3; padding: 7px 9px; font-size: 12px; text-transform: uppercase; letter-spacing: .5px; }
  td { padding: 7px 9px; border-bottom: 1px solid #eee7da; }
  .r { text-align: right; }
  .totals td { border: none; padding: 3px 9px; }
  .totals .grand td { border-top: 2px solid #2f5233; font-weight: bold; font-size: 16px; padding-top: 7px; }
  .box { border: 1px solid #e5ddcc; border-radius: 8px; padding: 10px 14px; margin: 8px 0; }
  .tag { display: inline-block; border: 1.5px solid #2f5233; border-radius: 999px; padding: 2px 12px; font-size: 12px; letter-spacing: 1px; color: #2f5233; font-weight: bold; }
  @media print { body { margin: 12mm; } .noprint { display: none; } }
</style></head><body>
<header>
  <div>
    <div class="brand">${esc(s.companyName)}</div>
    <div class="muted">${esc(s.companyAddress)}</div>
    <div class="muted">${esc(s.companyPhone)} · ${esc(s.companyEmail)}</div>
    ${s.gstin ? `<div class="muted">GSTIN: ${esc(s.gstin)}</div>` : ""}
    ${s.fssai ? `<div class="muted">FSSAI: ${esc(s.fssai)}</div>` : ""}
  </div>
  <div style="text-align:right">
    <span class="tag">${title}</span>
    <div style="margin-top:6px"><strong>${esc(docNo)}</strong></div>
    <div class="muted">${new Date(refund?.processedAt ?? order.invoiceAt ?? order.createdAt).toLocaleDateString("en-IN")}</div>
  </div>
</header>

<div class="box" style="margin-top:16px">
  <strong>Billed &amp; shipped to</strong><br>
  ${esc(order.customerName)} · ${esc(order.phone)}<br>
  ${esc(order.address)}, ${esc(order.city)} — ${esc(order.pincode)}<br>
  ${order.email ? `<span class="muted">${esc(order.email)}</span>` : ""}
</div>
<div class="box">
  <strong>Order</strong> ${esc(order.orderNo)} · ${new Date(order.createdAt).toLocaleDateString("en-IN")} ·
  <strong>Payment</strong> ${esc(paymentLabel)} ${refund ? "· Original invoice " + esc(order.invoiceNo ?? order.orderNo) : ""}
</div>

${!refund&&bundleSummary?`<div class="box"><strong>Bundle purchase summary</strong>${bundleSummary}<div class="muted">Component goods are itemised below; bundle discount is included in totals.</div></div>`:""}
${!refund&&promotionSummary?`<div class="box"><strong>Applied promotions</strong>${promotionSummary}</div>`:""}
<table>
  <thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead>
  <tbody>${refund ? "" : rows}</tbody>
</table>

<table class="totals">
  ${
    refund
      ? `<tr><td class="r muted" colspan="2">Original order total</td><td class="r" colspan="2">${rupees(order.total)}</td></tr>
         <tr class="grand"><td class="r" colspan="2">Credit note amount${refund.reference ? ` · ${esc(refund.reference)}` : ""}</td><td class="r" colspan="2">− ${rupees(refund.amount)}</td></tr>`
      : `<tr><td class="r muted" colspan="2">Subtotal</td><td class="r" colspan="2">${rupees(order.subtotal)}</td></tr>
         <tr><td class="r muted" colspan="2">Shipping</td><td class="r" colspan="2">${order.shipping ? rupees(order.shipping) : "FREE"}</td></tr>
         ${order.discount ? `<tr><td class="r muted" colspan="2">Discount${order.couponCode ? ` (${esc(order.couponCode)})` : ""}</td><td class="r" colspan="2">− ${rupees(order.discount)}</td></tr>` : ""}
         <tr class="grand"><td class="r" colspan="2">Total</td><td class="r" colspan="2">${rupees(order.total)}</td></tr>`
  }
</table>

${
  !refund && money ? `<p class="muted">Merchandise tax included after discount: ${rupees(money.merchandiseTaxPaise/100)}. Statutory GST invoice configuration requires merchant validation.</p>` : refund ? '<p class="muted">Payment refund receipt; not a statutory GST credit note.</p>' : '<p class="muted">Historical order: exact tax snapshot unavailable.</p>'
}

<p class="muted" style="margin-top:24px">${esc(s.policies.returns)}</p>
<p class="noprint muted">Print this page (Ctrl/Cmd+P) to save as PDF.</p>
</body></html>`;

    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control":"private, no-store", "content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" } });
  });
}
