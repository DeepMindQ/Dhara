// Reports & analytics (Section 6): date filters, search, sorting and CSV
// export. Every number comes from real database transactions.
// Abandoned-cart analytics are tracked client-side and land in a later phase.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { packsOf } from "@/lib/server/orders";
import { packAvailability } from "@/lib/server/inventory";
import { getSettings } from "@/lib/server/settings";
import {validateTaxDocument,type TaxDocumentInput} from "@/lib/server/tax-document";
import {paise} from "@/lib/money";
import {reportWorkbook} from "@/lib/server/xlsx";
import {audit} from "@/lib/server/audit";

type Row = Record<string, string | number | undefined>;

const toCsv = (columns: string[], rows: Row[]) => {
  const cell = (v: string | number | undefined) => {
    const raw = String(v ?? "");
    const s=typeof v==="string"&&/^[\s]*[=+\-@\t\r]/.test(raw)?"\u0027"+raw:raw;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.join(","), ...rows.map((r) => columns.map((c) => cell(r[c])).join(","))].join("\n");
};

export async function GET(req: Request) {
  return guarded(async () => {
    const actor=await requireRole("reports", "view");
    const url = new URL(req.url);
    const type = url.searchParams.get("type") ?? "sales";
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const format = url.searchParams.get("format") ?? "json";
    const granularity = url.searchParams.get("granularity") ?? "month";
    if(!["json","csv","xlsx"].includes(format))return json({error:"Unsupported report format"},400);
    if(["customers","payments","settlements","gst","returns_refunds"].includes(type)&&!["SUPER_ADMIN","FINANCE"].includes(actor.role))return json({error:"Restricted financial/customer report"},403);

    const valid=(d:string)=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(+new Date(d))&&new Date(d).toISOString().slice(0,10)===d;
    if((from&&!valid(from))||(to&&!valid(to))||(from&&to&&from>to))return json({error:"Invalid reporting dates"},400);
    const range={...(from?{gte:new Date(from+"T00:00:00+05:30")} : {}),...(to?{lt:new Date(+new Date(to+"T00:00:00+05:30")+86400000)}:{})};

    const orders = await db.order.findMany({
      where: Object.keys(range).length ? { createdAt: range } : {},
      include: { items: true, payments: true, refunds: true, returnRequests: true },
    });

    let columns: string[] = [];
    let rows: Row[] = [];
    let summary = "";

    if (type === "sales") {
      const live = orders.filter((o) => !["cancelled", "payment_failed", "payment_pending"].includes(o.status));
      const bucket = new Map<string, { orders: number; gross: number; refunds: number; net: number }>();
      for (const o of live) {
        const k = bucketKey(o.createdAt, granularity);
        const b = bucket.get(k) ?? { orders: 0, gross: 0, refunds: 0, net: 0 };
        b.orders += 1;
        b.gross += paise(o.total);
        b.net += paise(o.total);
        bucket.set(k, b);
      }
      const completedRefunds=await db.refund.findMany({where:{status:"completed",...(Object.keys(range).length?{processedAt:range}:{})}});
      for (const r of completedRefunds) {
          {
            const k = bucketKey(r.processedAt ?? r.createdAt, granularity);
            const b = bucket.get(k) ?? { orders: 0, gross: 0, refunds: 0, net: 0 };
            b.refunds += paise(r.amount);
            b.net -= paise(r.amount);
            bucket.set(k, b);
          }
      }
      columns = ["period", "orders", "gross_sales", "refunds", "net_sales"];
      rows = Array.from(bucket.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([period, v]) => ({
          period,
          orders: v.orders,
          gross_sales: v.gross/100,
          refunds: v.refunds/100,
          net_sales: v.net/100,
        }));
      summary = `Net ₹${(Array.from(bucket.values()).reduce((n,x)=>n+x.net,0)/100).toFixed(2)} across ${live.length} live orders`;
    } else if (type === "products" || type === "categories") {
      const categories=new Map((await db.product.findMany({select:{id:true,category:true}})).map(p=>[p.id,p.category]));
      const byKey = new Map<string, { units: number; revenue: number; orders: number }>();
      for (const o of orders) {
        if (["cancelled", "payment_failed","payment_pending"].includes(o.status)) continue;
        const seen=new Set<string>();
        for (const item of o.items) {
          const qty=item.qty-item.qtyCancelled;if(qty<=0)continue;
          const name = type === "products" ? item.name : categories.get(item.productId??"")??"Unclassified";
          const b = byKey.get(name) ?? { units: 0, revenue: 0, orders: 0 };
          b.units += qty;
          b.revenue += paise(item.unitPrice)*qty;
          if(!seen.has(name)){b.orders++;seen.add(name);}
          byKey.set(name, b);
        }
      }
      columns = [type === "products" ? "product" : "category", "units", "orders", "revenue"];
      rows = Array.from(byKey.entries())
        .sort((a, b) => b[1].revenue - a[1].revenue)
        .map(([name, v]) => ({ [type === "products" ? "product" : "category"]: name, ...v,revenue:v.revenue/100 }));
      summary = `${rows.length} ${type} rows`;
    } else if (type === "order_status") {
      const counts = new Map<string, number>();
      for (const o of orders) counts.set(o.status, (counts.get(o.status) ?? 0) + 1);
      columns = ["status", "orders"];
      rows = Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([status, n]) => ({ status, orders: n }));
      summary = `${orders.length} orders in range`;
    } else if (type === "inventory" || type === "low_stock") {
      const products = await db.product.findMany({ where: { isActive: true } });
      const settings = await getSettings();
      const availability = await packAvailability(
        products.map((p) => p.id),
        settings.minShelfLifeDays
      );
      columns = ["product", "sku", "pack", "price", "stock"];
      rows = products
        .flatMap((p) =>
          packsOf(p).map((pk) => ({
            product: p.name,
            sku: pk.sku ?? `${p.slug}-${pk.id}`,
            pack: pk.label,
            price: pk.price,
            stock: availability.get(`${p.id}:${pk.id}`) ?? 0,
          }))
        )
        .filter((r) => (type === "low_stock" ? r.stock <= 5 : true))
        .sort((a, b) => a.stock - b.stock);
      summary = `${rows.length} SKUs${type === "low_stock" ? " at or below threshold 5" : ""} (batch inventory)`;
    } else if (type === "batches") {
      // Batch/lot register with expiry tracking (food traceability).
      const batches = await db.productBatch.findMany({
        orderBy: [{ status: "asc" }, { bestBefore: { sort: "asc", nulls: "last" } }],
      });
      const products = await db.product.findMany({ select: { id: true, name: true, slug: true } });
      const pMap = new Map(products.map((p) => [p.id, p.name]));
      columns = ["product", "sku", "pack", "batch", "mfg", "best_before", "qty", "status"];
      rows = batches.map((b) => ({
        product: pMap.get(b.productId) ?? "—",
        sku: b.sku,
        pack: b.packLabel,
        batch: b.batchCode,
        mfg: b.mfgDate ? b.mfgDate.toISOString().slice(0, 10) : "—",
        best_before: b.bestBefore ? b.bestBefore.toISOString().slice(0, 10) : "—",
        qty: b.qty,
        status: b.status,
      }));
      summary = `${rows.length} batches`;
    } else if (type === "customers") {
      const users = await db.user.findMany({ where: { role: "CUSTOMER" } });
      const byUser = new Map<string, { orders: number; spent: number }>();
      for (const o of orders) {
        if (!o.userId || ["cancelled", "payment_failed","payment_pending"].includes(o.status)) continue;
        const b = byUser.get(o.userId) ?? { orders: 0, spent: 0 };
        b.orders += 1;
        b.spent += o.total;
        byUser.set(o.userId, b);
      }
      columns = ["customer", "email", "orders", "spent", "joined"];
      rows = users
        .map((u) => ({
          customer: u.name,
          email: u.email,
          orders: byUser.get(u.id)?.orders ?? 0,
          spent: byUser.get(u.id)?.spent ?? 0,
          joined: u.createdAt.toISOString().slice(0, 10),
        }))
        .sort((a, b) => b.spent - a.spent);
      summary = `${rows.length} customers`;
    } else if (type === "payments" || type === "settlements") {
      const payments = await db.payment.findMany({
        where: Object.keys(range).length ? { createdAt: range } : {},
        include: { order: { select: { orderNo: true } } },
      });
      columns =
        type === "payments"
          ? ["date", "order_no", "method", "amount", "status", "gateway_ref"]
          : ["date", "order_no", "amount", "charges", "charges_gst", "expected_net_before_adjustments", "bank_credit", "settlement_date", "settlement_ref", "reconciled"];
      rows = payments
        .filter((p) => (type === "settlements" ? p.status === "success" : true))
        .map((p) =>
          type === "payments"
            ? {
                date: p.createdAt.toISOString().slice(0, 10),
                order_no: p.order.orderNo,
                method: p.method,
                amount: p.amount,
                status: p.status,
                gateway_ref: p.gatewayPaymentId ?? p.gatewayOrderId ?? "",
              }
            : {
                date: p.createdAt.toISOString().slice(0, 10),
                order_no: p.order.orderNo,
                amount: p.amount,
                charges: p.feePaise===null?"":((p.feePaise-(p.feeTaxPaise??0))/100).toFixed(2),
                charges_gst: p.feeTaxPaise===null?"":(p.feeTaxPaise/100).toFixed(2),
                expected_net_before_adjustments:p.expectedNetPaise===null?"":(p.expectedNetPaise/100).toFixed(2),
                bank_credit:p.bankNetPaise===null?"":(p.bankNetPaise/100).toFixed(2),
                settlement_date: p.reconciled&&p.settlementDate?new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(p.settlementDate):"",
                settlement_ref: p.reconciled?p.settlementRef??"":"",
                reconciled:p.reconciled?"yes":"no",
              }
        );
      summary = `${rows.length} ${type} rows`;
    } else if (type === "cancellations") {
      columns = ["date", "order_no", "customer", "amount", "reason"];
      rows = orders
        .filter((o) => o.status === "cancelled")
        .map((o) => ({
          date: o.createdAt.toISOString().slice(0, 10),
          order_no: o.orderNo,
          customer: o.customerName,
          amount: o.total,
          reason: o.cancelReason ?? "",
        }));
      summary = `${rows.length} cancellations`;
    } else if (type === "returns_refunds") {
      const [returns, refunds] = await Promise.all([
        db.returnRequest.findMany({
          where: Object.keys(range).length ? { createdAt: range } : {},
          include: { order: { select: { orderNo: true } } },
        }),
        db.refund.findMany({
          where: Object.keys(range).length ? { createdAt: range } : {},
          include: { order: { select: { orderNo: true } } },
        }),
      ]);
      columns = ["date", "ref", "type", "order_no", "amount", "status"];
      rows = [
        ...returns.map((r) => ({
          date: r.createdAt.toISOString().slice(0, 10),
          ref: r.returnNo,
          type: r.type,
          order_no: r.order.orderNo,
          amount: r.refundable,
          status: r.status,
        })),
        ...refunds.map((r) => ({
          date: r.createdAt.toISOString().slice(0, 10),
          ref: r.refundNo,
          type: "refund",
          order_no: r.order.orderNo,
          amount: r.amount,
          status: r.status,
        })),
      ].sort((a, b) => b.date.localeCompare(a.date));
      summary = `${returns.length} returns · ${refunds.length} refunds`;
    } else if (type === "gst") {
      const docs=await db.taxDocument.findMany({where:Object.keys(range).length?{issuedOn:range}:{},orderBy:{issuedOn:"asc"}});
      columns=["document_type","document_no","issued_on","gstin","place_of_supply","taxable_value","cgst","sgst","igst","total_tax","gross"];
      rows=docs.map(doc=>{
        const input=JSON.parse(doc.snapshot) as TaxDocumentInput;
        const t=validateTaxDocument(input),sign=doc.kind==="credit_note"?-1:1;
        return {document_type:doc.kind,document_no:doc.number,issued_on:input.issuedOn,gstin:doc.supplierGstin,place_of_supply:input.placeOfSupply,taxable_value:sign*t.taxable/100,cgst:sign*t.cgst/100,sgst:sign*t.sgst/100,igst:sign*t.igst/100,total_tax:sign*(t.cgst+t.sgst+t.igst)/100,gross:sign*t.total/100};
      });
      summary=docs.length?docs.length+" externally reviewed GST records; verify against statutory filings":"No reviewed GST documents registered; no estimated statutory tax totals reported";
    } else if (type === "coupons") {
      const coupons = await db.coupon.findMany();
      const usage = new Map<string, { orders: number; discount: number }>();
      for (const o of orders) {
        if (!o.couponCode) continue;
        const b = usage.get(o.couponCode) ?? { orders: 0, discount: 0 };
        b.orders += 1;
        b.discount += o.discount;
        usage.set(o.couponCode, b);
      }
      columns = ["code", "kind", "value", "min_order", "uses", "used_count", "discount_given", "active"];
      rows = coupons.map((c) => ({
        code: c.code,
        kind: c.kind,
        value: c.value,
        min_order: c.minSubtotal,
        uses: usage.get(c.code)?.orders ?? 0,
        used_count: c.usedCount,
        discount_given: usage.get(c.code)?.discount ?? 0,
        active: c.active ? "yes" : "no",
      }));
      summary = `${coupons.length} coupons`;
    } else {
      return json({ error: "Unknown report type" }, 400);
    }

    if(format==="xlsx"){
      if(rows.length>50000)return json({error:"Select a narrower report range"},400);
      const workbook=reportWorkbook(columns,rows,[["Report",type],["From (IST)",from??"All time"],["To (IST)",to??"All time"],["Generated at (UTC)",new Date().toISOString()],["Rows",rows.length],["Summary",summary],["Currency","INR where applicable"]]);
      await audit(actor,"report.export","report",type,{after:{format,from,to,rows:rows.length}});
      return new Response(new Uint8Array(workbook),{headers:{"content-type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","content-disposition":`attachment; filename="dhara-${type}-${new Date().toISOString().slice(0,10)}.xlsx"`,"cache-control":"private, no-store"}});
    }
    if (format === "csv") {
      await audit(actor,"report.export","report",type,{after:{format,from,to,rows:rows.length}});
      return new Response(toCsv(columns, rows), {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "cache-control":"private, no-store",
          "content-disposition": `attachment; filename="dhara-${type}-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    return json({ type, columns, rows, summary, count: rows.length });
  });
}

function bucketKey(d: Date, granularity: string): string {
  d=new Date(+d+19800000);
  if (granularity === "day") return d.toISOString().slice(0, 10);
  if (granularity === "week") {
    const monday = new Date(d);
    const day = (d.getUTCDay() + 6) % 7;
    monday.setUTCDate(d.getUTCDate() - day);
    return monday.toISOString().slice(0, 10);
  }
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
