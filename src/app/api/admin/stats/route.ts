// Executive dashboard: every KPI computed from live database
// transactions — no hardcoded metrics. Low stock is derived from batch
// inventory (FEFO-eligible quantity per pack).
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole,can } from "@/lib/server/roles";
import { packsOf } from "@/lib/server/orders";
import { packAvailability } from "@/lib/server/inventory";
import { getSettings } from "@/lib/server/settings";
import {sumPaise,paise} from "@/lib/money";

export async function GET(req:Request) {
  return guarded(async () => {
    const actor=await requireRole("dashboard", "view");
    const canMargin=can(actor.role,"payments","manage",actor.staffAccess);

    const params=new URL(req.url).searchParams;
    const requested=params.get("period")??"30";
    if(!["7","30","90","all"].includes(requested))return json({error:"Invalid reporting period"},400);
    const days=requested==="all"?0:Number(requested);
    const now=new Date();
    const istDay=new Date(+now+19800000).toISOString().slice(0,10);
    const end=new Date(+new Date(istDay+"T00:00:00+05:30")+86400000);
    const start=days?new Date(+end-days*86400000):null;
    const previousStart=start?new Date(+start-days*86400000):null;
    const inPeriod=(d:Date|null)=>Boolean(d&&(!start||+d>=+start)&&+d<+end);
    const {orders,customers,products,payments,returns,refunds,tickets,coupons,availability,rules,recent,stockLots,marginEvidence}=await db.$transaction(async tx=>{
    const [orders, customers, products, payments, returns, refunds, tickets, coupons] =
      await Promise.all([
        tx.order.findMany({ select:{id:true,source:true,status:true,createdAt:true,expectedDelivery:true,total:true,userId:true,city:true,items:{select:{name:true,qty:true,qtyCancelled:true,lineTotal:true}}} }),
        tx.user.count({ where: { role: "CUSTOMER", isActive: true } }),
        tx.product.findMany({ where: { isActive: true } }),
        tx.payment.findMany(),
        tx.returnRequest.findMany({ include: { refunds: true } }),
        tx.refund.findMany(),
        tx.supportTicket.findMany(),
        tx.coupon.findMany(),
      ]);
    const settings=await getSettings(tx);
    const [availability,rules,recent]=await Promise.all([
      packAvailability(products.map(p=>p.id),settings.minShelfLifeDays,tx),
      tx.reorderRule.findMany(),
      tx.order.findMany({orderBy:[{createdAt:"desc"},{id:"desc"}],take:8,include:{items:true}})
    ]);
    const stockLots=await tx.productBatch.findMany({where:{qty:{gt:0}},select:{qty:true,bestBefore:true,status:true}});
    const marginOrders=canMargin?await tx.order.findMany({where:{status:{in:["delivered","returned"]},deliveredAt:{...(start?{gte:start}:{}),lt:end}},select:{id:true,items:{select:{id:true,qty:true,qtyCancelled:true,unitPrice:true}}}}):[];
    const marginCosts=canMargin&&marginOrders.length?await tx.orderItemCost.findMany({where:{orderId:{in:marginOrders.map(o=>o.id)}},select:{itemId:true,unitCostPaise:true}}):[];
    return {orders,customers,products,payments,returns,refunds,tickets,coupons,availability,rules,recent,stockLots,marginEvidence:{orders:marginOrders,costs:marginCosts}};
    },{isolationLevel:"RepeatableRead",timeout:25000,maxWait:10000});

    const paidOrders = orders.filter(
      (o) => !["cancelled", "payment_failed", "payment_pending"].includes(o.status)
    );
    const periodOrders=orders.filter(o=>inPeriod(o.createdAt));
    const periodConfirmed=paidOrders.filter(o=>inPeriod(o.createdAt));
    const previousConfirmed=previousStart&&start?paidOrders.filter(o=>+o.createdAt>=+previousStart&&+o.createdAt<+start):[];
    const cancelled = periodOrders.filter((o) => o.status === "cancelled");
    const grossPaise=sumPaise(periodConfirmed.map(o=>o.total));
    const grossSales=grossPaise/100;
    const previousGross=sumPaise(previousConfirmed.map(o=>o.total))/100;
    const refundedPaise=sumPaise(refunds.filter(r=>r.status==="completed"&&inPeriod(r.processedAt)).map(r=>r.amount));
    const refundTotal=refundedPaise/100;
    const netSales=(grossPaise-refundedPaise)/100;

    const thresholds=new Map(rules.map(r=>[r.productId+":"+r.packId,r.minimum]));
    const lowStockPacks = products.flatMap((p) =>
      packsOf(p)
        .map((pk) => ({
          product: p.name,
          slug: p.slug,
          pack: pk.label,
          stock: availability.get(`${p.id}:${pk.id}`) ?? 0,
          minimum:thresholds.get(p.id+":"+pk.id)??5,
        }))
        .filter((r) => r.stock <= r.minimum)
    );

    const pendingOrders = orders.filter((o) =>
      ["placed", "confirmed", "processing", "ready"].includes(o.status)
    ).length;
    const pendingRefunds = refunds.filter((r) =>
      ["pending", "approved", "processing"].includes(r.status)
    );
    const pendingSettlement = payments
      .filter((p) => ["success","partially_refunded","refunded"].includes(p.status) && !p.reconciled)
      .reduce((s, p) => s + paise(p.amount), 0)/100;
    const paymentExceptions = payments.filter((p) => p.status === "failed").length;

    // sales by month (last 6)
    const monthly = new Map<string, number>();
    const overdue=orders.filter(o=>["shipped","out_for_delivery","delivery_failed"].includes(o.status)&&o.expectedDelivery&&+o.expectedDelivery<+now).length;
    const stalePacking=orders.filter(o=>["placed","confirmed","processing","ready"].includes(o.status)&&+o.createdAt<+now-2*86400000).length;
    for (let i = 5; i >= 0; i--) {
      const local=new Date(+now+19800000);const d=new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth()-i,1));
      monthly.set(d.toISOString().slice(0,7),0);
    }
    for (const o of paidOrders) {
      const k = new Date(+o.createdAt+19800000).toISOString().slice(0,7);
      if (monthly.has(k)) monthly.set(k, (monthly.get(k) ?? 0) + paise(o.total));
    }
    const salesSeries = Array.from(monthly.entries()).map(([month, total]) => ({
      month,
      total:total/100,
    }));

    const statusCounts: Record<string, number> = {};
    for (const o of orders) statusCounts[o.status] = (statusCounts[o.status] ?? 0) + 1;

    const channel=new Map<string,{name:string;orders:number;value:number}>();
    for(const o of periodConfirmed){const v=channel.get(o.source)??{name:o.source,orders:0,value:0};v.orders++;v.value+=paise(o.total);channel.set(o.source,v);}
    const collections=new Map<string,{name:string;value:number}>();
    for(const p of payments.filter(p=>inPeriod(p.collectedAt)&&["success","partially_refunded","refunded"].includes(p.status))){const v=collections.get(p.method)??{name:p.method,value:0};v.value+=paise(p.amount);collections.set(p.method,v);}
    const dayBuckets=new Map<string,{date:string;orders:number;value:number}>();
    const productTotals=new Map<string,{name:string;units:number;value:number}>();
    const cityTotals=new Map<string,{name:string;orders:number;value:number}>();
    const bucketStart=start??new Date(+end-90*86400000);
    for(let t=+bucketStart;t<+end;t+=86400000){const date=new Date(t+19800000).toISOString().slice(0,10);dayBuckets.set(date,{date,orders:0,value:0});}
    for(const o of periodConfirmed){
      const d=dayBuckets.get(new Date(+o.createdAt+19800000).toISOString().slice(0,10));if(d){d.orders++;d.value+=paise(o.total);}
      const name=o.city.trim()||"Unspecified";const city=cityTotals.get(name)??{name,orders:0,value:0};city.orders++;city.value+=paise(o.total);cityTotals.set(name,city);
      for(const i of o.items){const qty=i.qty-i.qtyCancelled;if(qty<=0||i.qty<=0)continue;const v=productTotals.get(i.name)??{name:i.name,units:0,value:0};v.units+=qty;v.value+=Math.round(paise(i.lineTotal)*qty/i.qty);productTotals.set(i.name,v);}
    }
    const rank=<T extends {value:number}>(m:Map<string,T>)=>[...m.values()].sort((a,b)=>b.value-a.value).slice(0,10).map(v=>({...v,value:v.value/100}));
    const marginById=new Map(marginEvidence.costs.map(c=>[c.itemId,c.unitCostPaise]));
    let merchandisePaise=0,costPaise=0,units=0,missingUnits=0;
    for(const o of marginEvidence.orders)for(const i of o.items){const q=Math.max(0,i.qty-i.qtyCancelled);units+=q;merchandisePaise+=paise(i.unitPrice)*q;const c=marginById.get(i.id);if(c===undefined)missingUnits+=q;else costPaise+=c*q;}
    const expiry={sellable:products.reduce((n,p)=>n+packsOf(p).reduce((s,pk)=>s+(availability.get(p.id+":"+pk.id)??0),0),0),expiring:stockLots.filter(b=>b.bestBefore&&+b.bestBefore>+now&&+b.bestBefore<=+now+30*86400000).reduce((n,b)=>n+b.qty,0),expired:stockLots.filter(b=>b.bestBefore&&+b.bestBefore<=+now).reduce((n,b)=>n+b.qty,0)};
    return json({
      stock:expiry,margin:canMargin?{deliveredOrders:marginEvidence.orders.length,units,missingUnits,merchandisePaise,costPaise,marginPaise:units>0&&missingUnits===0?merchandisePaise-costPaise:null}:null,
      intelligence:{confirmedOrders:periodConfirmed.length,averageOrder:periodConfirmed.length?Math.round(grossPaise/periodConfirmed.length)/100:null,recordedCollections:[...collections.values()].reduce((n,v)=>n+v.value,0)/100,daily:[...dayBuckets.values()].map(d=>({...d,value:d.value/100})),dailyDays:days||90,products:rank(productTotals),cities:rank(cityTotals),asOf:now.toISOString()},
      channelSeries:[...channel.values()].map(v=>({...v,value:v.value/100})),collectionSeries:[...collections.values()].map(v=>({...v,value:v.value/100})),
      period:{days,from:start?.toISOString()??null,to:end.toISOString(),previousGross,previousOrders:previousConfirmed.length},
      kpis: {
        grossSales,
        netSales,
        totalOrders: periodOrders.length,
        customers,
        pendingOrders,
        refundAmount: refundTotal,
        activeProducts: products.length,
        lowStockSkus: lowStockPacks.length,
        pendingSettlements: pendingSettlement,
        cancelledOrders: cancelled.length,
        couponUsage: coupons.reduce((s, c) => s + c.usedCount, 0),
      },
      salesSeries,
      statusBreakdown: statusCounts,
      actionRequired: {
        newOrders: orders.filter((o) => o.status === "placed").length,
        lowStock: lowStockPacks.length,
        returnRequests: returns.filter((r) => r.status === "requested").length,
        pendingRefunds: pendingRefunds.length,
        supportTickets: tickets.filter((t) => ["open", "in_progress"].includes(t.status)).length,
        paymentExceptions,
        overdue,stalePacking,
      },
      lowStockList: lowStockPacks.slice(0, 12),
      recentOrders: recent.map((o) => ({
        id: o.id,
        orderNo: o.orderNo,
        customer: o.customerName,
        city: o.city,
        items: o.items.length,
        total: o.total,
        status: o.status,
        createdAt: o.createdAt,
      })),
    });
  });
}
