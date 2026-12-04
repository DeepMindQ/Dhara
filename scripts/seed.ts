// Development/staging fixture seed — prohibited in commercial production:
//
//  BASE (always runs, safe in production):
//    • products from the catalog with SKU/MRP/tax + food-label fields
//      (ingredients, allergens, net quantity, HSN)
//    • ProductBatch inventory rows (batch codes, mfg/best-before dates)
//    • email templates (configurable, editable by Super Admin)
//    • store settings + real launch coupons (zero usage)
//
//  DEMO (only when ALLOW_DEMO_SEED=true — NEVER in production):
//    • staff accounts, demo customers, ~44 orders across the lifecycle,
//      payments, returns/refunds, tickets, reviews, audit entries.
//    • Production staff access is bootstrapped with
//      `bun run provision:admin` (one-time token), never by this script.
//
// Usage:
//   bun scripts/seed.ts            → base fixture only (development/staging)
//   ALLOW_DEMO_SEED=true bun scripts/seed.ts  → base + demo (dev/staging)
import { PrismaClient } from "@prisma/client";
import { CATALOG } from "../src/lib/catalog";
import { REVIEW_SEEDS } from "../src/lib/social";
import { DEFAULT_EMAIL_TEMPLATES } from "../src/lib/server/email";
import { scryptSync, randomBytes } from "node:crypto";

const db = new PrismaClient();

const DEMO = process.env.ALLOW_DEMO_SEED === "true" && process.env.APP_ENV !== "production";

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

const rnd = (n: number) => Math.floor(Math.random() * n);
const pick = <T,>(arr: T[]): T => arr[rnd(arr.length)];
const daysAgo = (d: number) => new Date(Date.now() - d * 86400 * 1000);
const daysAhead = (d: number) => new Date(Date.now() + d * 86400 * 1000);

// deterministic SKU per catalog pack
const skuOf = (slug: string, packId: string) =>
  `DH-${slug.split("-")[0].slice(0, 4).toUpperCase()}-${packId.toUpperCase()}`;

// Starting inventory per pack (visible low-stock cases for the dashboards).
const STOCKS: Record<string, number[]> = {
  "groundnut-oil": [46, 24, 4],
  "coconut-oil": [38, 2, 0],
  default: [30, 18, 9],
};

// Food-label data (FSSAI labelling rules) keyed by slug.
const FOOD: Record<string, { ingredients: string; allergens: string; hsn: string }> = {
  "groundnut-oil": { ingredients: "100% cold-pressed groundnut (peanut) oil. Nothing else.", allergens: "Peanuts (groundnuts)", hsn: "1508" },
  "coconut-oil": { ingredients: "100% cold-pressed coconut oil. Nothing else.", allergens: "Coconut", hsn: "1513" },
  "sesame-oil": { ingredients: "100% cold-pressed sesame (til) oil. Nothing else.", allergens: "Sesame seeds", hsn: "1515" },
  "mustard-oil": { ingredients: "100% cold-pressed mustard (kachi ghani) oil. Nothing else.", allergens: "Mustard seeds", hsn: "1514" },
  "bilona-ghee": { ingredients: "Cow milk butter from cultured curd (A2), traditionally churned.", allergens: "Milk", hsn: "0405" },
  "raw-honey": { ingredients: "100% raw multi-floral forest honey. Unheated, unfiltered beyond straining.", allergens: "None", hsn: "0409" },
  default: { ingredients: "Single-ingredient, unrefined. See the product label for details.", allergens: "None", hsn: "1701" },
};

async function main() {
  if(process.env.NODE_ENV==="production"||process.env.APP_ENV==="production")throw Error("Bundled seed contains illustrative stock and product metadata. Commercial databases must be initialized by migrations and owner-approved admin entry, never this seed.");
  /* ——— products (SKU, MRP, tax, food-label fields) ——— */
  for (const c of CATALOG) {
    const packs = c.packs.map((p) => ({
      ...p,
      sku: skuOf(c.slug, p.id),
      mrp: Math.round(p.price * 1.12),
      // NOTE: stock deliberately NOT stored here any more — it lives in
      // ProductBatch rows; the seed creates those below.
    }));
    const taxRate = ["Raw Honey", "Jaggery", "Coconut Powder"].some((k) => c.name.includes(k)) ? 0 : 5;
    const food = FOOD[c.slug] ?? FOOD.default;
    await db.product.upsert({
      where: { slug: c.slug },
      update: { packs: JSON.stringify(packs), taxRate },
      create: {
        slug: c.slug,
        name: c.name,
        tagline: c.tagline,
        description: c.description,
        category: c.category,
        material: c.material,
        source: c.source,
        image: c.image,
        unit: c.unit,
        featured: c.featured,
        sortOrder: c.sortOrder,
        taxRate,
        packs: JSON.stringify(packs),
        specs: JSON.stringify(c.specs),
        ingredients: food.ingredients,
        allergens: food.allergens,
        hsnCode: food.hsn,
        netQty: c.packs[0]?.label ?? null,
        storageNote: "Store in a cool, dark place away from direct sunlight. Natural sedimentation is a sign of purity.",
      },
    });
  }
  console.log(`Seeded ${CATALOG.length} products (SKU/MRP/tax/food-label fields)`);

  /* ——— batch inventory (the sellable stock) ——— */
  const products = await db.product.findMany({ orderBy: { sortOrder: "asc" } });
  let batchCount = 0;
  for (const p of products) {
    const packs = JSON.parse(p.packs) as { id: string; label: string; sku?: string; price: number }[];
    const stockSet = STOCKS[p.slug] ?? STOCKS.default;
    for (const [idx, pk] of packs.entries()) {
      const qty = stockSet[Math.min(idx, stockSet.length - 1)];
      const batchCode = `${p.slug.slice(0, 3).toUpperCase()}-B${new Date().getFullYear() % 100}${String(new Date().getMonth() + 1).padStart(2, "0")}${String.fromCharCode(65 + idx)}`;
      const existing = await db.productBatch.findUnique({ where: { batchCode } });
      if (existing) continue;
      await db.productBatch.create({
        data: {
          productId: p.id,
          packId: pk.id,
          packLabel: pk.label,
          sku: pk.sku ?? skuOf(p.slug, pk.id),
          batchCode,
          mfgDate: daysAgo(21),
          bestBefore: daysAhead(300),
          qty,
          status: "active",
          note: "Opening stock (seeded) — adjust from the Inventory module",
        },
      });
      batchCount++;
    }
  }
  console.log(`Seeded ${batchCount} inventory batches (mfg / best-before dates)`);

  /* ——— email templates (configurable) ——— */
  for (const t of DEFAULT_EMAIL_TEMPLATES) {
    await db.emailTemplate.upsert({
      where: { key: t.key },
      update: {},
      create: { key: t.key, name: t.name, subject: t.subject, body: t.body },
    });
  }
  console.log(`Seeded ${DEFAULT_EMAIL_TEMPLATES.length} email templates`);

  /* ——— settings ——— */
  await db.setting.upsert({
    where: { key: "store" },
    update: {},
    create: { key: "store", value: JSON.stringify({}) },
  });

  /* ——— launch coupons (real marketing codes, zero usage) ——— */
  const coupons = [
    { code: "WELCOME50", kind: "flat", value: 50, minSubtotal: 499, maxDiscount: null as number | null, maxUses: null as number | null, validTo: null as Date | null },
    { code: "FESTIVE10", kind: "pct", value: 10, minSubtotal: 1999, maxDiscount: 200, maxUses: 100, validTo: daysAhead(90) },
    { code: "GANUGA15", kind: "pct", value: 15, minSubtotal: 2999, maxDiscount: 300, maxUses: 50, validTo: daysAhead(60) },
  ];
  for (const c of coupons) {
    await db.coupon.upsert({
      where: { code: c.code },
      update: {},
      create: {
        code: c.code,
        kind: c.kind,
        value: c.value,
        minSubtotal: c.minSubtotal,
        maxDiscount: c.maxDiscount,
        maxUses: c.maxUses,
        validTo: c.validTo,
        active: true,
      },
    });
  }
  console.log(`Seeded ${coupons.length} launch coupons`);

  if (!DEMO) {
    console.log("ALLOW_DEMO_SEED is not set — skipping demo transactions (production-safe mode).");
    console.log("Super Admin bootstrap: bun run provision:admin");
    return;
  }
  console.log("ALLOW_DEMO_SEED=true — seeding demo transactions…");

  const marker = await db.setting.findUnique({ where: { key: "seed-demo-data" } });
  if (marker) {
    console.log("Demo transactions already present — skipping.");
    return;
  }
  await db.setting.create({ data: { key: "seed-demo-data", value: JSON.stringify({ at: new Date().toISOString() }) } });

  /* ——— demo staff accounts (DEVELOPMENT ONLY — never in production) ——— */
  const staff = [
    { name: "Dhara Admin", email: process.env.ADMIN_EMAIL || "admin@dharanaturals.in", password: process.env.ADMIN_PASSWORD || "DharaAdmin@2026", role: "SUPER_ADMIN" },
    { name: "Ravi Operations", email: "ops@dharanaturals.in", password: "Ops@2026", role: "OPERATIONS" },
    { name: "Nirmala Finance", email: "finance@dharanaturals.in", password: "Fin@2026", role: "FINANCE" },
    { name: "Suresh Support", email: "support@dharanaturals.in", password: "Sup@2026", role: "SUPPORT" },
  ];
  for (const s of staff) {
    await db.user.upsert({
      where: { email: s.email },
      update: { role: s.role, passwordHash: hashPassword(s.password), isActive: true, isVerified: true },
      create: {
        name: s.name,
        email: s.email,
        passwordHash: hashPassword(s.password),
        role: s.role,
        isActive: true,
        isVerified: true,
        lastLoginAt: daysAgo(rnd(5)),
        createdAt: daysAgo(180),
      },
    });
  }
  console.log(`Seeded ${staff.length} DEMO staff accounts (dev only!)`);

  /* ——— demo reviews ——— */
  let reviewCount = 0;
  for (const [slug, reviews] of Object.entries(REVIEW_SEEDS)) {
    const product = await db.product.findUnique({ where: { slug } });
    if (!product) continue;
    for (const r of reviews) {
      const exists = await db.review.findFirst({
        where: { productId: product.id, author: r.author, title: r.title },
      });
      if (exists) continue;
      await db.review.create({
        data: {
          productId: product.id,
          author: r.author,
          city: r.city ?? null,
          rating: r.rating,
          title: r.title,
          body: r.body,
          verified: r.verified,
          approved: true,
          createdAt: new Date(r.date),
        },
      });
      reviewCount++;
    }
  }
  console.log(`Seeded ${reviewCount} reviews`);

  const liveProducts = products.filter((p) => p.isActive);
  const packOf = (p: (typeof products)[number]) => {
    const packs = JSON.parse(p.packs) as { id: string; label: string; price: number; sku?: string; mrp?: number }[];
    return { product: p, pack: pick(packs), packs };
  };

  /* ——— demo customers ——— */
  const customers = [
    { name: "Lakshmi Devi", email: "lakshmi@example.com", phone: "9876543210", city: "Vijayawada", pin: "520001" },
    { name: "Rama Rao", email: "ramarao@example.com", phone: "9848012345", city: "Hyderabad", pin: "500081" },
    { name: "Sita Mahalakshmi", email: "sita@example.com", phone: "9701023456", city: "Guntur", pin: "522001" },
    { name: "Krishna Murthy", email: "krishna.m@example.com", phone: "9912345678", city: "Visakhapatnam", pin: "530001" },
    { name: "Padma Latha", email: "padma@example.com", phone: "9440011223", city: "Rajahmundry", pin: "533101" },
    { name: "Anjaneyulu", email: "anji@example.com", phone: "9866445566", city: "Kurnool", pin: "518001" },
    { name: "Vijaya Lakshmi", email: "vijaya@example.com", phone: "9010203040", city: "Tirupati", pin: "517501" },
    { name: "Srinivas Reddy", email: "srinivas@example.com", phone: "9849098490", city: "Warangal", pin: "506001" },
    { name: "Geetha Rani", email: "geetha@example.com", phone: "9490034567", city: "Nellore", pin: "524001" },
    { name: "Prasad Babu", email: "prasad@example.com", phone: "9676789456", city: "Kakinada", pin: "533001" },
    { name: "Saroja Devi", email: "saroja@example.com", phone: "9885567123", city: "Eluru", pin: "534001", blocked: true },
    { name: "Mohana Rao", email: "mohana@example.com", phone: "9000011122", city: "Anantapur", pin: "515001" },
  ];
  const customerRows: { id: string; email: string; name: string; phone: string | null }[] = [];
  for (const c of customers) {
    customerRows.push(
      await db.user.create({
        data: {
          name: c.name,
          email: c.email,
          phone: c.phone,
          passwordHash: hashPassword("Customer@2026"),
          role: "CUSTOMER",
          isVerified: true,
          isActive: !c.blocked,
          lastLoginAt: daysAgo(rnd(20)),
          createdAt: daysAgo(60 + rnd(120)),
        },
      })
    );
  }
  console.log(`Seeded ${customerRows.length} demo customers (login: any email / Customer@2026)`);

  /* ——— demo orders across the lifecycle ——— */
  const plan: { status: string; count: number; ageRange: [number, number] }[] = [
    { status: "delivered", count: 26, ageRange: [30, 170] },
    { status: "out_for_delivery", count: 2, ageRange: [1, 2] },
    { status: "shipped", count: 3, ageRange: [2, 4] },
    { status: "ready", count: 2, ageRange: [1, 2] },
    { status: "processing", count: 2, ageRange: [0, 1] },
    { status: "confirmed", count: 2, ageRange: [0, 1] },
    { status: "placed", count: 3, ageRange: [0, 1] },
    { status: "cancelled", count: 3, ageRange: [5, 60] },
    { status: "payment_failed", count: 1, ageRange: [2, 3] },
  ];

  type CreatedOrder = { id: string; orderNo: string; userId: string; total: number; status: string; createdAt: Date; items: { productId: string; name: string; packLabel: string; unitPrice: number; qty: number; taxRate: number }[] };
  const createdOrders: CreatedOrder[] = [];
  let orderSeq = 10000;

  for (const p of plan) {
    for (let i = 0; i < p.count; i++) {
      const customer = pick(customerRows);
      const meta = customers.find((c) => c.email === customer.email)!;
      const age = p.ageRange[0] + rnd(p.ageRange[1] - p.ageRange[0]);
      const createdAt = daysAgo(age);

      const lineCount = 1 + rnd(3);
      const items: { productId: string; name: string; packLabel: string; sku: string; mrp: number; taxRate: number; unitPrice: number; qty: number; lineTotal: number }[] = [];
      for (let li = 0; li < lineCount; li++) {
        const { product, pack } = packOf(pick(liveProducts));
        if (items.some((it) => it.productId === product.id && it.packLabel === pack.label)) continue;
        const qty = 1 + rnd(2);
        items.push({
          productId: product.id,
          name: product.name,
          packLabel: pack.label,
          sku: pack.sku ?? "",
          mrp: pack.mrp ?? pack.price,
          taxRate: product.taxRate,
          unitPrice: pack.price,
          qty,
          lineTotal: pack.price * qty,
        });
      }
      if (!items.length) continue;

      const subtotal = items.reduce((s, it) => s + it.lineTotal, 0);
      const shipping = subtotal >= 999 ? 0 : 59;
      const useCoupon = rnd(10) < 3;
      const coupon = useCoupon ? pick(coupons) : null;
      const discount =
        coupon && subtotal >= coupon.minSubtotal
          ? coupon.kind === "flat"
            ? Math.min(coupon.value, subtotal)
            : Math.min(Math.round((subtotal * coupon.value) / 100), coupon.maxDiscount ?? 999)
          : 0;
      const total = subtotal + shipping - discount;
      const taxTotal = items.reduce(
        (s, it) => s + Math.round((it.lineTotal * it.taxRate) / (100 + it.taxRate)),
        0
      );
      const method = pick(["cod", "cod", "upi", "razorpay", "razorpay"]) as "cod" | "upi" | "razorpay";
      const cancelled = p.status === "cancelled";

      const order = await db.order.create({
        data: {
          orderNo: `DHN-${(orderSeq++).toString(36).toUpperCase()}`,
          userId: customer.id,
          customerName: customer.name,
          phone: customer.phone ?? "9999999999",
          email: customer.email,
          address: `${12 + rnd(80)}-${13 + rnd(60)}, ${pick(["Main Road", "Temple Street", "Gandhi Road", "Ring Road", "Kothur Centre"])}`,
          city: meta.city,
          pincode: meta.pin,
          paymentMethod: method,
          couponCode: discount ? coupon!.code : null,
          subtotal,
          shipping,
          discount,
          taxTotal,
          total,
          status: p.status,
          createdAt,
          expectedDelivery: new Date(createdAt.getTime() + 5 * 86400 * 1000),
          cancelledAt: cancelled ? new Date(createdAt.getTime() + 86400 * 1000) : null,
          cancelReason: cancelled
            ? pick(["ordered by mistake", "found a local option", "delivery was too slow", "price drop expected"])
            : null,
          invoiceNo: ["delivered", "returned", "out_for_delivery", "shipped", "ready", "processing", "confirmed", "placed"].includes(p.status)
            ? `INV-${createdAt.getFullYear()}${String(createdAt.getMonth() + 1).padStart(2, "0")}-${(orderSeq - 10000).toString().padStart(4, "0")}`
            : null,
          invoiceAt: ["delivered", "out_for_delivery", "shipped", "ready", "processing", "confirmed", "placed"].includes(p.status)
            ? createdAt
            : null,
          trackingNumber: ["shipped", "out_for_delivery", "delivered"].includes(p.status)
            ? `${pick(["DTDC", "Bluedart", "Delhivery"])}${1000000 + rnd(8999999)}`
            : null,
          courier: ["shipped", "out_for_delivery", "delivered"].includes(p.status)
            ? pick(["Delhivery", "DTDC", "Blue Dart"])
            : null,
          items: {
            create: items.map((it) => ({
              productId: it.productId,
              name: it.name,
              packLabel: it.packLabel,
              sku: it.sku,
              mrp: it.mrp,
              taxRate: it.taxRate,
              unitPrice: it.unitPrice,
              qty: it.qty,
              lineTotal: it.lineTotal,
              // Historical demo orders carry batch-code snapshots only.
              batchCode: `${it.sku?.slice(3, 11) ?? "DH"}-B${createdAt.getFullYear() % 100}${String(createdAt.getMonth() + 1).padStart(2, "0")}${pick(["A", "B"])}`,
            })),
          },
        },
      });

      /* payment rows */
      if (method === "razorpay") {
        const paid = p.status !== "payment_failed";
        await db.payment.create({
          data: {
            orderId: order.id,
            method: "razorpay",
            gateway: "razorpay",
            gatewayOrderId: `order_${(100000 + rnd(899999)).toString(36)}`,
            gatewayPaymentId: paid ? `pay_${(100000 + rnd(899999)).toString(36)}` : null,
            amount: total,
            status: paid ? "success" : "failed",
            failureReason: paid ? null : "insufficient funds",
            ...(paid
              ? {
                  charges: Math.round(total * 0.02),
                  chargesGst: Math.round(total * 0.02 * 0.18),
                  netSettlement: total - Math.round(total * 0.02) - Math.round(total * 0.02 * 0.18),
                  settlementDate: new Date(createdAt.getTime() + 3 * 86400 * 1000),
                  settlementRef: `UTR${100000000 + rnd(899999999)}`,
                  reconciled: age > 10,
                }
              : {}),
            createdAt,
          },
        });
      } else {
        await db.payment.create({
          data: {
            orderId: order.id,
            method: method,
            amount: total,
            status: p.status === "delivered" ? "success" : cancelled ? "failed" : "pending",
            failureReason: cancelled ? "order cancelled by customer" : null,
            ...(p.status === "delivered" && method === "upi"
              ? {
                  gateway: "upi",
                  gatewayPaymentId: `upi_${(100000 + rnd(899999)).toString(36)}`,
                  netSettlement: total,
                  settlementDate: new Date(createdAt.getTime() + 2 * 86400 * 1000),
                  settlementRef: `UTR${100000000 + rnd(899999999)}`,
                  reconciled: age > 10,
                }
              : {}),
            createdAt,
          },
        });
      }

      /* notifications for the buyer */
      await db.notification.create({
        data: {
          userId: customer.id,
          type: "order",
          title: `Order ${order.orderNo} placed`,
          body: `Thank you! Your order of ₹${total} is confirmed.`,
          link: `/account?tab=orders&order=${order.orderNo}`,
          read: age > 15,
          createdAt,
        },
      });
      if (["shipped", "out_for_delivery", "delivered"].includes(p.status)) {
        await db.notification.create({
          data: {
            userId: customer.id,
            type: "shipment",
            title: `Order ${order.orderNo} shipped`,
            body: `Courier ${order.courier} · AWB ${order.trackingNumber}`,
            link: `/account?tab=orders&order=${order.orderNo}`,
            read: age > 15,
            createdAt: new Date(createdAt.getTime() + 2 * 86400 * 1000),
          },
        });
      }
      if (p.status === "delivered") {
        await db.notification.create({
          data: {
            userId: customer.id,
            type: "delivery",
            title: `Order ${order.orderNo} delivered`,
            body: "Enjoy the harvest! Leave a review to help other families.",
            link: `/account?tab=orders&order=${order.orderNo}`,
            read: age > 15,
            createdAt: new Date(createdAt.getTime() + 5 * 86400 * 1000),
          },
        });
      }

      createdOrders.push({
        id: order.id,
        orderNo: order.orderNo,
        userId: customer.id,
        total,
        status: p.status,
        createdAt,
        items: items.map((it) => ({
          productId: it.productId,
          name: it.name,
          packLabel: it.packLabel,
          unitPrice: it.unitPrice,
          qty: it.qty,
          taxRate: it.taxRate,
        })),
      });
    }
  }
  console.log(`Seeded ${createdOrders.length} orders across the lifecycle`);

  /* ——— returns + refunds on delivered orders ——— */
  const delivered = createdOrders.filter((o) => o.status === "delivered").slice(0, 6);
  let returnsMade = 0;
  for (const [i, o] of delivered.entries()) {
    if (i < 4) {
      const type = i < 3 ? "return" : "replacement";
      const returnNo = `RET-${(1000 + returnsMade).toString(36).toUpperCase()}`;
      const refundable = type === "return" ? Math.round(o.items[0].unitPrice * o.items[0].qty) : 0;
      const status = i === 0 ? "requested" : i === 1 ? "approved" : i === 2 ? "completed" : "picked_up";
      const request = await db.returnRequest.create({
        data: {
          returnNo,
          orderId: o.id,
          userId: o.userId,
          type,
          reason: pick(["Item arrived damaged", "Quality not as expected", "Wrong item delivered", "Changed my mind"]),
          comment: "Bottle seal was slightly leaking on arrival.",
          items: JSON.stringify([{ name: o.items[0].name, packLabel: o.items[0].packLabel, qty: 1 }]),
          status,
          refundable,
          createdAt: daysAgo(3 + i * 10),
          processedAt: status === "requested" ? null : daysAgo(2 + i * 10),
        },
      });
      if (i === 1 && type === "return") {
        await db.refund.create({
          data: {
            refundNo: `RFD-${(2000 + i).toString(36).toUpperCase()}`,
            returnId: request.id,
            orderId: o.id,
            amount: refundable,
            status: "pending",
            method: "original",
            createdAt: daysAgo(9),
          },
        });
      }
      if (i === 2 && type === "return") {
        const payment = await db.payment.findFirst({ where: { orderId: o.id, status: "success" } });
        await db.refund.create({
          data: {
            refundNo: `RFD-${(2100 + i).toString(36).toUpperCase()}`,
            paymentId: payment?.id ?? null,
            returnId: request.id,
            orderId: o.id,
            amount: refundable,
            status: "completed",
            method: "original",
            reference: `UTR${300000000 + rnd(599999999)}`,
            note: "Refunded to source after quality check.",
            createdAt: daysAgo(20),
            processedAt: daysAgo(17),
          },
        });
        await db.order.update({ where: { id: o.id }, data: { status: "returned" } });
      }
      returnsMade++;
    }
  }
  console.log(`Seeded ${returnsMade} return/replacement requests with refunds`);

  /* ——— support tickets ——— */
  const ticketSeeds = [
    { subject: "Oil bottle leaked in transit", category: "delivery" as const, status: "in_progress", order: true, msg: "The coconut oil bottle cap was loose and some oil leaked into the box. Please help.", reply: "So sorry! We have raised a replacement — it ships tomorrow. Could you share a photo on WhatsApp?" },
    { subject: "Where is my order DHN-2?", category: "order" as const, status: "resolved", order: true, msg: "Tracking has not moved for 3 days.", reply: "The parcel was held at the Vijayawada hub — it is out for delivery today." },
    { subject: "Bulk order for a function", category: "product" as const, status: "open", order: false, msg: "I need 15 litres of groundnut oil for a family function on the 20th. Can you supply?", reply: null },
    { subject: "Change delivery address", category: "order" as const, status: "closed", order: true, msg: "Please deliver to my office instead.", reply: "Updated — the courier will call before delivery." },
    { subject: "Ghee authenticity question", category: "product" as const, status: "resolved", order: false, msg: "Is the bilona ghee from cow or buffalo milk?", reply: "Cow milk, from partner farms in Chittoor — bilona method, batches of 30 kg." },
  ];
  for (const [i, t] of ticketSeeds.entries()) {
    const customer = pick(customerRows);
    const messages: { sender: string; authorName: string; body: string; createdAt: Date }[] = [
      { sender: "customer", authorName: customer.name, body: t.msg, createdAt: daysAgo(6 - i) },
      ...(t.reply ? [{ sender: "admin", authorName: "Suresh Support", body: t.reply, createdAt: daysAgo(6 - i - 0.4) }] : []),
    ];
    await db.supportTicket.create({
      data: {
        ticketNo: `TKT-${(3000 + i).toString(36).toUpperCase()}`,
        userId: customer.id,
        name: customer.name,
        email: customer.email,
        category: t.category,
        subject: t.subject,
        orderNo: t.order ? pick(createdOrders).orderNo : null,
        status: t.status,
        priority: i === 0 ? "high" : "normal",
        assignedTo: t.reply ? (await db.user.findUnique({ where: { email: "support@dharanaturals.in" } }))?.id ?? null : null,
        createdAt: daysAgo(7 - i),
        updatedAt: daysAgo(6 - i),
        messages: { create: messages },
      },
    });
  }
  console.log(`Seeded ${ticketSeeds.length} support tickets with threads`);

  /* ——— audit trail sample ——— */
  const auditSeeds = [
    { actorName: "Ravi Operations", actorRole: "OPERATIONS", action: "order.status", entity: "order", before: { status: "placed" }, after: { status: "confirmed" } },
    { actorName: "Ravi Operations", actorRole: "OPERATIONS", action: "order.status", entity: "order", before: { status: "processing" }, after: { status: "ready" } },
    { actorName: "Dhara Admin", actorRole: "SUPER_ADMIN", action: "product.update", entity: "product", before: { price: 380 }, after: { price: 400 } },
    { actorName: "Nirmala Finance", actorRole: "FINANCE", action: "payment.reconcile", entity: "payment", before: { reconciled: false }, after: { reconciled: true, netSettlement: 391 } },
    { actorName: "Nirmala Finance", actorRole: "FINANCE", action: "refund.completed", entity: "refund", before: { status: "pending" }, after: { status: "completed" } },
    { actorName: "Dhara Admin", actorRole: "SUPER_ADMIN", action: "staff.create", entity: "user", before: null, after: { email: "ops@dharanaturals.in", role: "OPERATIONS" } },
    { actorName: "Suresh Support", actorRole: "SUPPORT", action: "ticket.reply", entity: "ticket", before: null, after: { status: "in_progress" } },
  ];
  for (const [i, a] of auditSeeds.entries()) {
    await db.auditLog.create({
      data: {
        actorName: a.actorName,
        actorRole: a.actorRole,
        action: a.action,
        entity: a.entity,
        entityId: pick(createdOrders).id,
        before: a.before ? JSON.stringify(a.before) : null,
        after: JSON.stringify(a.after),
        createdAt: daysAgo(1 + i),
      },
    });
  }
  console.log(`Seeded ${auditSeeds.length} audit log entries`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
