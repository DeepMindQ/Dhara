import {attachVisit} from "@/lib/server/commerce-visits";
// Checkout: server-computed pricing, FEFO batch allocation with atomic
// stock reservation, coupon validation with atomic usage increment, atomic
// invoice numbering, payment ledger rows and lifecycle notifications —
// all inside ONE database transaction (no oversell, no dangling rows).
import { db } from "@/lib/db";
import { json, type SessionUser } from "@/lib/server/auth";
import {
  orderNo,
  packsOf,
  validateCoupon,
  nextInvoiceNo,
} from "@/lib/server/orders";
import {
  planAndReserveBatches,
  InsufficientStockError,
  StockConflictError,
} from "@/lib/server/inventory";
import { notify } from "@/lib/server/notify";
import { queueBusinessEmail } from "@/lib/server/outbox";
import { getSettings } from "@/lib/server/settings";
import {shippingForPolicy,sameCheckoutPolicy} from "@/lib/checkout-policy";
import { env } from "@/lib/env";
import { z } from "zod";
import { createHash,randomUUID } from "node:crypto";
import {mixedBundleMoney,quantityShare,type ItemValue} from "@/lib/server/bundle-accounting";
import { isServiceablePin } from "@/lib/server/serviceability";
import {promotionPrice,allocatedMoney,PROMOTION_PREFIX} from "@/lib/server/promotions";
import { orderMoney } from "@/lib/server/order-money";
import {bundleEnabled,bundleQuote,type BundlePlan} from "@/lib/bundle-commerce";
import {paise,validMoney,sumPaise} from "@/lib/money";

const itemSchema = z.object({
  productId: z.string().min(1),
  packId: z.string().min(1),
  qty: z.number().int().min(1).max(20),
  expectedUnitPrice:z.number().optional(),
});

const orderSchema = z.object({
  customerName: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/),
  email: z.string().trim().email().optional().or(z.literal("")),
  address: z.string().trim().min(10).max(300),
  city: z.string().trim().min(2).max(60),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
  paymentMethod: z.enum(["cod", "upi", "razorpay"]),
  couponCode: z.string().trim().uppercase().optional().or(z.literal("")),
  expectedCouponDiscount:z.number().optional(),
  expectedShipping:z.number().nonnegative().optional(),
  expectedPromotionQuote:z.string().regex(/^[a-f0-9]{64}$/).optional(),
  items: z.array(itemSchema).min(1).max(30),
});

export async function createCommerceOrder(req:Request,user:Pick<SessionUser,"id"|"email"|"role">|null,offline?:{actor:SessionUser;source:"phone"|"whatsapp"|"walk_in"}) {
    const parsed = orderSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success)
      return json({ error: "Please check the delivery details and try again" }, 400);
    const input = parsed.data;
    const checkoutKey = req.headers.get("idempotency-key");
    if (checkoutKey && !/^[A-Za-z0-9_-]{16,100}$/.test(checkoutKey)) return json({error:"Invalid checkout key"},400);
    if (!offline && env.isProduction && (!user || user.role !== "CUSTOMER")) return json({error:"Sign in with a verified customer account before checkout"},401);
    if ((offline||env.isProduction) && !checkoutKey) return json({error:"Checkout key required"},400);
    if(offline&&input.paymentMethod==="razorpay")return json({error:"Offline order must use COD or UPI on delivery"},400);
    if (input.paymentMethod === "razorpay" && !user) return json({error:"Sign in before online payment"},401);
    const checkoutHash = createHash("sha256").update(JSON.stringify(offline?{input,source:offline.source,customer:user?.id??null}:input)).digest("hex");
    const offlineKey=offline&&checkoutKey?offline.actor.id+":"+checkoutKey:null;
    const existing = offlineKey?await db.order.findUnique({where:{offlineKey},include:{items:true}}):user && checkoutKey ? await db.order.findUnique({where:{userId_checkoutKey:{userId:user.id,checkoutKey}},include:{items:true}}) : null;
    if (existing) {
      if (existing.checkoutHash !== checkoutHash) return json({error:"Checkout key already used for a different basket"},409);
      return checkoutResponse(existing, true);
    }
    const onlineAllowed = env.razorpayEnabled || env.paymentSimulation;
    if (input.paymentMethod === "razorpay" && !onlineAllowed)
      return json(
        { error: "Online payments are not enabled yet — please choose COD or UPI on delivery" },
        400
      );

    // Resolve every line against the live catalog so prices are computed
    // server-side (never trust client totals).
    let subtotal = 0;
    const lines: {
      productId: string;
      category:string;
      packId: string;
      name: string;
      packLabel: string;
      sku: string | null;
      mrp: number | null;
      taxRate: number;
      unitPrice: number;
      qty: number;
      lineTotal: number;
    }[] = [];

    const bundleItems=input.items.filter(i=>i.productId.startsWith("bundle:"));
    const bundleRows:{key:string;value:string}[]=[];
    const bundles:{plan:BundlePlan;quantity:number;netPaise:number}[]=[];
    type Group={items:{productId:string;packId:string;qty:number;expectedUnitPrice?:number}[];netPaise?:number};
    const groups:Group[]=[];
    const direct=input.items.filter(i=>!i.productId.startsWith("bundle:"));
    if(direct.length)groups.push({items:direct});
    if(bundleItems.length){
      if(!bundleEnabled()||offline||input.couponCode||bundleItems.some(i=>i.packId!=="bundle"))return json({error:"Bundle checkout is available online without additional coupons"},400);
      if(new Set(bundleItems.map(i=>i.productId)).size!==bundleItems.length)return json({error:"Combine duplicate bundles"},400);
      for(const it of bundleItems){
        const row=await db.setting.findUnique({where:{key:"bundle-plan:"+it.productId.slice(7)}});
        if(!row)return json({error:"Bundle unavailable"},409);
        try{const plan=JSON.parse(row.value) as BundlePlan,q=bundleQuote(plan,it.qty,it.expectedUnitPrice);bundleRows.push(row);bundles.push({plan,quantity:it.qty,netPaise:q.netPaise});groups.push({items:q.items,netPaise:q.netPaise});}catch(e){return json({error:(e as Error).message},409);}
      }
    }
    const resolvedGroups:{lines:(typeof lines)[number][];netPaise?:number}[]=[];
    for(const group of groups){
    const groupLines:(typeof lines)[number][]=[];
    const resolvedItems=group.items;
    for (const it of resolvedItems) {
      const product = await db.product.findFirst({
        where: { OR: [{ id: it.productId }, { slug: it.productId }] },
      });
      if (!product || !product.isActive)
        return json({ error: `Not available: ${it.productId}` }, 400);
      const packs = packsOf(product);
      const pack = packs.find((p) => p.id === it.packId);
      if (!pack) return json({ error: `Unknown pack for ${product.name}` }, 400);
      if (!validMoney(pack.price) || pack.price < 0.01 || pack.price > 1000000) return json({error:"Product price unavailable"},409);
      if(it.expectedUnitPrice!==undefined&&(!validMoney(it.expectedUnitPrice)||paise(it.expectedUnitPrice)!==paise(pack.price)))return json({error:"Product price changed; review your basket"},409);
      const prior = groupLines.find(l=>l.productId===product.id && l.packId===it.packId);
      if (prior) return json({error:"Duplicate product pack; combine quantities before checkout"},400);
      const lineTotal = paise(pack.price)*it.qty/100;
      groupLines.push({
        productId: product.id,
        category:product.category,
        packId: it.packId,
        name: product.name,
        packLabel: pack.label,
        sku: pack.sku ?? null,
        mrp: typeof pack.mrp === "number" ? pack.mrp : null,
        taxRate: product.taxRate,
        unitPrice: pack.price,
        qty: it.qty,
        lineTotal,
      });
    }

    resolvedGroups.push({lines:groupLines,netPaise:group.netPaise});
    }
    let mixed:ReturnType<typeof mixedBundleMoney>|null=null;
    if(bundles.length){
      try{mixed=mixedBundleMoney(resolvedGroups,0);}catch(e){return json({error:(e as Error).message},409);}
      for(const line of mixed.lines){const original=resolvedGroups.flatMap(g=>g.lines).find(l=>l.productId===line.productId&&l.packId===line.packId)!;lines.push({...original,qty:line.qty,lineTotal:line.lineTotal});}
    }else lines.push(...resolvedGroups.flatMap(g=>g.lines));
    subtotal=sumPaise(lines.map(l=>l.lineTotal))/100;
    const settings = await getSettings();
    const shipping = shippingForPolicy(mixed?mixed.money.totalPaise/100:subtotal,settings);
    if(input.expectedShipping!==undefined&&(!validMoney(input.expectedShipping)||paise(input.expectedShipping)!==paise(shipping)))return json({error:"Delivery charges changed. Reopen checkout and review the updated total before ordering."},409);
    let discount=mixed?mixed.money.discountPaise/100:0;
    let couponCode: string | null = null;
    let couponId: string | undefined;
    const couponContext={lines,customerId:!offline&&user?.role==="CUSTOMER"?user.id:null};
    const quoted=!offline&&!bundles.length?await promotionPrice(lines,input.couponCode??"",couponContext.customerId):null;
    if(quoted){
      if((quoted.applied.length||input.expectedPromotionQuote)&&input.expectedPromotionQuote!==quoted.fingerprint)return json({error:"Offers or catalogue prices changed; review your basket"},409);
      if(input.expectedCouponDiscount!==undefined&&(!validMoney(input.expectedCouponDiscount)||paise(input.expectedCouponDiscount)!==quoted.couponPaise))return json({error:"Coupon value changed; apply again"},409);
      discount=quoted.totalDiscountPaise/100;couponId=quoted.couponId;couponCode=couponId?input.couponCode??null:null;
    }else if (input.couponCode) {
      const c = await validateCoupon(input.couponCode, subtotal,db,couponContext);
      if (c.ok) {
        couponCode = input.couponCode;
        discount = c.discount;
        if(input.expectedCouponDiscount!==undefined&&(!validMoney(input.expectedCouponDiscount)||paise(input.expectedCouponDiscount)!==paise(discount)))return json({error:"Coupon value changed; apply the coupon again"},409);
        couponId = c.couponId;
      } else {
        return json({ error: c.error ?? "Coupon not valid" }, 400);
      }
    }

    const hasPromotion=Boolean(quoted?.applied.length);
    const money = mixed?mixedBundleMoney(resolvedGroups,shipping).money:hasPromotion?allocatedMoney(lines,quoted!.net,shipping):orderMoney(lines,discount,shipping);
    const taxTotal = money.merchandiseTaxPaise/100;
    const total = money.totalPaise/100;
    if(total<=0 || money.totalPaise>2147483647) return json({error:"Order amount outside supported range"},400);
    const status = input.paymentMethod === "razorpay" ? "payment_pending" : "placed";
    const eta = new Date(Date.now()+settings.deliverySlaDays*86400000);
    if (!isServiceablePin(input.pincode,settings.deliveryPinPrefixes,env.isProduction)) return json({error:"Delivery is not available for this PIN code"},400);
    if (input.paymentMethod === "cod" && !settings.codEnabled) return json({error:"Cash on delivery is unavailable"},400);
    let replayed = false;

    // ONE transaction: batch reservation → invoice number → coupon usage →
    // order + items (with batch snapshots) + payment row. Any conflict
    // rolls everything back — no oversell, no partial orders.
    const createOrder = async () =>
      db.$transaction(
        async (tx) => {
          if(offlineKey){
            await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${offlineKey}))`;
            const prior=await tx.order.findUnique({where:{offlineKey},include:{items:true,payments:true}});
            if(prior){if(prior.checkoutHash!==checkoutHash)throw json({error:"Offline key already used for a different order"},409);replayed=true;return prior;}
          }else if (user && checkoutKey) {
            await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${user.id + ":" + checkoutKey}))`;
            const prior = await tx.order.findUnique({where:{userId_checkoutKey:{userId:user.id,checkoutKey}},include:{items:true,payments:true}});
            if (prior) {
              if (prior.checkoutHash !== checkoutHash) throw json({error:"Checkout key already used for a different basket"},409);
              replayed = true; return prior;
            }
          }
          // The store policy is read once for pricing and rechecked before any stock or order mutation.
          await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock_shared(hashtext(${"dhara-store-settings"}))`;
          await tx.$queryRaw`SELECT "key" FROM "Setting" WHERE "key" = ${"store"} FOR SHARE`;
          if(!sameCheckoutPolicy(settings,await getSettings(tx)))throw json({error:"Store delivery settings changed. Reopen checkout and review the updated details."},409);
          if(user?.id)await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"customer-commerce:"+user.id}))`;
          if(quoted)await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock_shared(hashtext(${PROMOTION_PREFIX}))`;
          if(bundleRows.length){
            await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"bundle-plan:"}))`;
            for(const row of bundleRows){const fresh=await tx.setting.findUnique({where:{key:row.key}});if(!fresh||fresh.value!==row.value||!bundleEnabled())throw json({error:"Bundle changed; review your basket"},409);}
          }
          for(const pid of [...new Set(lines.map(l=>l.productId))].sort()){
            await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${pid} FOR SHARE`;
            const fresh=await tx.product.findUnique({where:{id:pid}});
            if(!fresh||!fresh.isActive||lines.filter(l=>l.productId===pid).some(l=>fresh.taxRate!==l.taxRate||fresh.category!==l.category||!packsOf(fresh).some(pk=>pk.id===l.packId&&paise(pk.price)===paise(l.unitPrice))))throw json({error:"Catalogue changed; review your basket"},409);
          }
          if(couponId)await tx.$queryRaw`SELECT "id" FROM "Coupon" WHERE "id" = ${couponId} FOR UPDATE`;
          if(quoted){
            let fresh;try{fresh=await promotionPrice(lines,input.couponCode??"",couponContext.customerId,tx);}catch(e){if(e instanceof Response)throw json({error:"Offers or coupon changed; review basket"},409);throw e;}
            if(fresh.fingerprint!==quoted.fingerprint)throw json({error:"Offers changed; review basket"},409);
          }
          await tx.$queryRaw`SELECT set_config('dhara.stock_reference',${checkoutKey??"checkout"},true)`;
          const allocations = await planAndReserveBatches(
            tx,
            lines.map(({productId,packId,qty})=>({productId,packId,qty})).sort((a,b)=>(a.productId+":"+a.packId).localeCompare(b.productId+":"+b.packId)),
            settings.minShelfLifeDays
          );

          const invoiceNo = status === "placed" ? await nextInvoiceNo(tx) : null;

          if (couponId) {
            if(!quoted){
            const fresh = await validateCoupon(couponCode!, subtotal, tx,couponContext);
            if (!fresh.ok || fresh.discount !== discount || fresh.couponId !== couponId) throw json({error:fresh.error??"Coupon changed; review your basket"},409);}
            const used = await tx.coupon.updateMany({
              where: {
                id: couponId,
                active: true,

              },
              data: { usedCount: { increment: 1 } },
            });
            if (used.count === 0) throw new Error("This code just reached its usage limit");
          }

          // One order item per (line, batch) slice — exact recall traceability.
          const itemValues:ItemValue[]=[];
          const itemRows = allocations.flatMap((alloc) => {
            const line = lines.find((l) => l.productId === alloc.productId && l.packId === alloc.packId)!;
            let offset=0;const lineIndex=lines.indexOf(line);
            return alloc.slices.map((slice) => {const id=randomUUID();{itemValues.push({id,qty:slice.qty,netPaise:quantityShare(money.items[lineIndex].netPaise,line.qty,offset,slice.qty)});offset+=slice.qty;}return ({id,
              productId: line.productId,
              name: line.name,
              packLabel: line.packLabel,
              sku: line.sku,
              mrp: line.mrp,
              taxRate: line.taxRate,
              unitPrice: line.unitPrice,
              qty: slice.qty,
              lineTotal: paise(line.unitPrice)*slice.qty/100,
              batchId: slice.batchId,
              batchCode: slice.batchCode,
              bestBefore: slice.bestBefore,
            });});
          });

          const created=await tx.order.create({
            data: {
              orderNo: orderNo(),
              userId: user?.id ?? null,
              source:offline?.source??"website",
              offlineKey,
              checkoutKey: !offline&&user ? checkoutKey : null,
              checkoutHash: (offline||user) && checkoutKey ? checkoutHash : null,
              customerName: input.customerName,
              phone: input.phone,
              email: input.email || user?.email || null,
              address: input.address,
              city: input.city,
              pincode: input.pincode,
              notes: input.notes || null,
              paymentMethod: input.paymentMethod,
              couponCode,
              subtotal,
              shipping,
              discount,
              taxTotal,
              financialSnapshot: JSON.stringify({...money,itemValues,...(bundles.length?{bundles,itemValues,...(bundles.length===1?{bundle:bundles[0]}:{})}:{}),...(hasPromotion?{promotions:quoted!.applied,couponPaise:quoted!.couponPaise,itemValues}:{})}),
              total,
              status,
              expectedDelivery: eta,
              ...(invoiceNo ? { invoiceNo, invoiceAt: new Date() } : {}),
              items: { create: itemRows },
              payments: {
                create: {
                  method: input.paymentMethod,
                  gateway: input.paymentMethod === "razorpay" ? "razorpay" : null,
                  amount: total,
                  status: "pending",
                },
              },
            },
            include: { items: true, payments: true },
          });
          if(!offline)await attachVisit(tx,req.headers.get("x-commerce-visit"),created.id);
          await tx.orderEvent.create({data:{orderId:created.id,kind:"created",status,actorName:offline?.actor.name??"Customer"}});
          if(status==="placed") await queueBusinessEmail(tx,"order:"+created.id,created.email,"order_confirmed",{orderNo:created.orderNo,total:`₹${total}`,eta:eta.toDateString(),name:created.customerName,items:String(itemCountOf(created))});
          await tx.auditLog.create({data:{actorId:offline?.actor.id??user?.id??null,actorName:offline?.actor.name??"Customer",actorRole:offline?.actor.role??user?.role??"system",action:"order.create",entity:"order",entityId:created.id,after:JSON.stringify({orderNo:created.orderNo,total,paymentMethod:input.paymentMethod,...(bundles.length?{bundles}: {})})}});
          return created;
        },
        { timeout: 20000, maxWait: 10000 }
      );

    let order;
    try {
      order = await createOrder();
    } catch (e) {
      if (e instanceof InsufficientStockError || e instanceof StockConflictError)
        return json({ error: (e as Error).message, retry: true }, 409);
      if (String((e as Error)?.message).includes("usage limit"))
        return json({ error: "This code just reached its usage limit" }, 409);
      throw e;
    }

    if (replayed) return checkoutResponse(order,true);
    await notify(
      user?.id,
      status === "placed" ? "order" : "system",
      status === "placed" ? `Order ${order.orderNo} placed` : `Complete payment for ${order.orderNo}`,
      status === "placed"
        ? `Thank you! Your order of ₹${total} is confirmed and will reach you by ${eta.toDateString()}.`
        : `Your order of ₹${total} is awaiting payment.`
    );

    return checkoutResponse(order,false);
}
function checkoutResponse(order: {id:string;orderNo:string;subtotal:number;shipping:number;discount:number;taxTotal:number;total:number;status:string;expectedDelivery:Date|null;paymentMethod:string;items:{qty:number}[]}, replayed:boolean) {
  return json({ok:true,orderId:order.id,orderNo:order.orderNo,subtotal:order.subtotal,shipping:order.shipping,discount:order.discount,taxTotal:order.taxTotal,total:order.total,itemCount:itemCountOf(order),status:order.status,expectedDelivery:order.expectedDelivery,paymentMode:order.paymentMethod==="razorpay"?(env.razorpayEnabled?"razorpay":"simulation"):"manual",replayed},replayed?200:201);
}

function itemCountOf(order: { items: { qty: number }[] }) {
  return order.items.reduce((n, i) => n + i.qty, 0);
}

