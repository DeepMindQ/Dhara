"use client";

// Executive dashboard (Section 2): KPI grid, 6-month sales chart, order
// status breakdown, action-required queue and low-stock list. All values
// from /api/admin/stats — database transactions only.
import * as React from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell, Legend } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Package,
  Users,
  IndianRupee,
  PackageCheck,
  AlertTriangle,
  Undo2,
  Landmark,
  ShoppingBasket,
  Percent,
} from "lucide-react";
import { StatusChip, rupees, api } from "./shared";

type Stats = {
  period:{days:number;from:string|null;to:string;previousGross:number;previousOrders:number};
  kpis: {
    grossSales: number;
    netSales: number;
    totalOrders: number;
    customers: number;
    pendingOrders: number;
    refundAmount: number;
    activeProducts: number;
    lowStockSkus: number;
    pendingSettlements: number;
    cancelledOrders: number;
    couponUsage: number;
  };
  salesSeries: { month: string; total: number }[];
  channelSeries?:{name:string;orders:number;value:number}[];
  collectionSeries?:{name:string;value:number}[];
  statusBreakdown: Record<string, number>;
  actionRequired: {
    newOrders: number;
    lowStock: number;
    returnRequests: number;
    pendingRefunds: number;
    supportTickets: number;
    paymentExceptions: number;
    overdue:number;
    stalePacking:number;
  };
  lowStockList: { product: string; pack: string; stock: number }[];
  recentOrders: {
    id: string;
    orderNo: string;
    customer: string;
    city: string;
    items: number;
    total: number;
    status: string;
    createdAt: string;
  }[];
};

const monthName = (m: string) => {
  const [y, mm] = m.split("-");
  return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][
    Number(mm) - 1
  ];
};

export function Overview({onNavigate,request=api,demo=false}:{onNavigate:(id:string,status?:string,query?:string)=>void;request?:typeof api;demo?:boolean}) {
  const [stats, setStats] = React.useState<Stats | null>(null);
  const [error,setError]=React.useState(false);
  const [period,setPeriod]=React.useState("30");

  const load = React.useCallback(async () => {
    try{const {ok,data}=await request<Stats>("/api/admin/stats?period="+period);if(!ok)throw Error("Unavailable");setStats(data);setError(false);}catch{setError(true);}
  }, [period,request]);

  React.useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(t);
  }, [load]);

  if(error) return <div className="rounded-xl border p-6">Business data could not be loaded. <button className="underline" onClick={()=>void load()}>Retry</button></div>;
  if (!stats) return <p role="status" className="py-12 text-center text-muted-foreground">Loading business overview…</p>;

  const kpis = [
    { label: "Confirmed order value", value: rupees(stats.kpis.grossSales), icon: IndianRupee },
    { label: "Order value minus period refunds", value: rupees(stats.kpis.netSales), icon: Landmark },
    { label: "Total Orders", value: String(stats.kpis.totalOrders), icon: ShoppingBasket },
    { label: "Customers", value: String(stats.kpis.customers), icon: Users },
    { label: "Pending Orders", value: String(stats.kpis.pendingOrders), icon: PackageCheck },
    { label: "Refund Amount", value: rupees(stats.kpis.refundAmount), icon: Undo2 },
    { label: "Active Products", value: String(stats.kpis.activeProducts), icon: Package },
    { label: "Low Stock SKUs", value: String(stats.kpis.lowStockSkus), icon: AlertTriangle },
    { label: "Captured, unreconciled", value: rupees(stats.kpis.pendingSettlements), icon: Landmark },
    { label: "Coupon Uses", value: String(stats.kpis.couponUsage), icon: Percent },
  ];

  const actions = [
    { label: "New orders", value: stats.actionRequired.newOrders, tone: "gold", target:"orders",status:"placed" },
    { label: "Low-stock products", value: stats.actionRequired.lowStock, tone: "red",target:"inventory-intelligence" },
    { label: "Return requests", value: stats.actionRequired.returnRequests, tone: "gold",target:"returns" },
    { label: "Pending refunds", value: stats.actionRequired.pendingRefunds, tone: "gold",target:"refunds" },
    { label: "Support tickets", value: stats.actionRequired.supportTickets, tone: "gold",target:"tickets" },
    { label: "Payment exceptions", value: stats.actionRequired.paymentExceptions, tone: "red",target:"payments" },
    {label:"Ready for courier",value:stats.statusBreakdown.ready??0,tone:"gold",target:"fulfilment",status:"ready"},
    {label:"Delivery exceptions",value:(stats.statusBreakdown.delivery_failed??0)+(stats.statusBreakdown.returned_to_origin??0)+(stats.statusBreakdown.partially_delivered??0),tone:"red",target:"fulfilment",status:"exceptions"},
    {label:"Overdue deliveries",value:stats.actionRequired.overdue,tone:"red",target:"fulfilment",status:"overdue"},
    {label:"Unfulfilled over 48 hours",value:stats.actionRequired.stalePacking,tone:"gold",target:"fulfilment",status:"stale_packing"},
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-[#214334] px-5 py-4 text-white"><p className="text-xs uppercase tracking-widest text-[#c6d9c9]">Business overview · {stats.period.days?`last ${stats.period.days} calendar days (IST)`:"all time"}</p><h2 className="mt-1 text-xl font-semibold">Your operations at a glance</h2><p className="mt-1 text-xs text-[#d8e7db]">{demo?"Fictional demonstration figures":"Database-backed figures"} · operational queues and stock are current, not period-filtered.</p><div className="mt-3 flex flex-wrap items-center gap-2">{[["7","7 days"],["30","30 days"],["90","90 days"],["all","All time"]].map(([id,label])=><button key={id} type="button" onClick={()=>setPeriod(id)} className={`rounded-md border px-3 py-1.5 text-xs ${period===id?"bg-white text-[#214334]":"border-white/30 text-white"}`}>{label}</button>)}</div>{stats.period.days>0&&<p className="mt-2 text-xs text-[#d8e7db]">Previous equivalent period: confirmed order value {rupees(stats.period.previousGross)} · {stats.period.previousOrders} confirmed orders</p>}</div>
      {/* KPI grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {kpis.map((k) => (
          <Card key={k.label} className="rounded-xl border-border/70 bg-card shadow-sm">
            <CardContent className="p-4">
              <k.icon className="h-4 w-4 text-leaf-dark" aria-hidden />
              <p className="mt-2 font-display text-xl leading-none text-forest">{k.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{k.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* sales performance */}
        <Card className="rounded-xl border-border/70 bg-card shadow-sm lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold text-forest">Confirmed order value (rolling 6 months)</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.salesSeries.map((s) => ({ name: monthName(s.month), sales: s.total }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(59,44,24,0.08)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#564b3d" }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#564b3d" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => (v >= 100000 ? `₹${Math.round(v / 100000)}L` : `₹${v / 1000}k`)}
                />
                <Tooltip
                  cursor={{ fill: "rgba(47,82,51,0.06)" }}
                  formatter={(value) => [rupees(Number(value)), "Confirmed order value"]}
                  contentStyle={{ borderRadius: 12, border: "1px solid #eee7da", fontSize: 12 }}
                />
                <Bar dataKey="sales" fill="#2f5233" radius={[6, 6, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* action required */}
        <Card className="rounded-xl border-border/70 bg-card shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold text-forest">Action required</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {actions.map((a) => (
              <button type="button" onClick={()=>onNavigate(a.target,a.status??"all")}
                key={a.label}
                className="flex w-full items-center justify-between rounded-lg border border-border/60 bg-secondary/30 px-3 py-2 text-left text-sm hover:border-leaf"
              >
                <span className="text-forest/80">{a.label}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-sm font-bold tabular-nums ${
                    a.value > 0
                      ? a.tone === "red"
                        ? "bg-destructive/10 text-destructive"
                        : "bg-gold/20 text-gold-dark"
                      : "bg-leaf/10 text-leaf-dark"
                  }`}
                >
                  {a.value}
                </span>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">{[{title:"Order lifecycle · current",data:Object.entries(stats.statusBreakdown).map(([name,value])=>({name:name.replaceAll("_"," "),value})),currency:false},{title:"Sales channels · selected period",data:stats.channelSeries??[],currency:true},{title:"Recorded collections · selected period",data:stats.collectionSeries??[],currency:true}].map(chart=><Card key={chart.title} className="rounded-xl"><CardHeader><CardTitle className="text-base">{chart.title}</CardTitle></CardHeader><CardContent>{chart.data.some(d=>d.value>0)?<div className="h-64"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={chart.data} dataKey="value" nameKey="name" innerRadius={45} outerRadius={78}>{chart.data.map((d,i)=><Cell key={d.name} fill={["#214334","#476b3d","#805b20","#285e70","#864831","#55635a"][i%6]}/>)}</Pie><Tooltip formatter={v=>chart.currency?rupees(Number(v)):Number(v)}/><Legend wrapperStyle={{fontSize:12}} formatter={value=><span className="text-forest">{value}</span>}/></PieChart></ResponsiveContainer></div>:<p className="py-12 text-center text-sm text-muted-foreground">No recorded activity in this view.</p>}</CardContent></Card>)}</div>
      <div className="grid gap-4 lg:grid-cols-3">
        {/* order status */}
        <Card className="rounded-xl border-border/70 bg-card shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold text-forest">Order status</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {Object.entries(stats.statusBreakdown).map(([status, n]) => (
              <span key={status} className="flex items-center gap-1.5">
                <StatusChip status={status} />
                <span className="text-sm font-bold tabular-nums text-forest">{n}</span>
              </span>
            ))}
          </CardContent>
        </Card>

        {/* low stock */}
        <Card className="rounded-xl border-border/70 bg-card shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold text-forest">Low stock · configured thresholds</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-sm">
            {stats.lowStockList.length === 0 ? (
              <p className="text-muted-foreground">No active pack at or below its reorder threshold.</p>
            ) : (
              stats.lowStockList.map((s, i) => (
                <div key={i} className="flex items-center justify-between">
                  <span className="truncate text-forest/85">
                    {s.product} · {s.pack}
                  </span>
                  <span className={`font-bold tabular-nums ${s.stock === 0 ? "text-destructive" : "text-gold-dark"}`}>
                    {s.stock}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* recent orders */}
        <Card className="rounded-xl border-border/70 bg-card shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold text-forest">Latest orders</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {stats.recentOrders.map((o) => (
              <button type="button" onClick={()=>onNavigate("orders","all",o.orderNo)} key={o.id} className="flex w-full items-center justify-between gap-2 text-left text-sm hover:underline">
                <span className="min-w-0">
                  <span className="font-semibold text-forest">{o.orderNo}</span>
                  <span className="ml-1.5 truncate text-xs text-muted-foreground">
                    {o.customer} · {o.city}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-forest">{rupees(o.total)}</span>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
