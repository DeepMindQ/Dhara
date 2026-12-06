"use client";

// Executive dashboard (Section 2): KPI grid, 6-month sales chart, order
// status breakdown, action-required queue and low-stock list. All values
// from /api/admin/stats — database transactions only.
import * as React from "react";
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell, Legend } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  RefreshCw, ArrowUpRight, Package,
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
  stock?:{sellable:number;expiring:number;expired:number};
  margin?:{deliveredOrders:number;units:number;missingUnits:number;merchandisePaise:number;costPaise:number;marginPaise:number|null}|null;
  intelligence?:{dailyDays?:number;confirmedOrders:number;averageOrder:number|null;recordedCollections:number;daily:{date:string;orders:number;value:number}[];products:{name:string;units:number;value:number}[];cities:{name:string;orders:number;value:number}[];asOf:string};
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

export function Overview({onNavigate,request=api,demo=false,allowedTargets}:{allowedTargets?:string[];onNavigate:(id:string,status?:string,query?:string)=>void;request?:typeof api;demo?:boolean}) {
  const [stats, setStats] = React.useState<Stats | null>(null);
  const [error,setError]=React.useState(false);
  const [period,setPeriod]=React.useState("30");
  const [trend,setTrend]=React.useState<"value"|"orders">("value");
  const [showTrendData,setShowTrendData]=React.useState(false);
  const requestSequence=React.useRef(0);
  const [refreshing,setRefreshing]=React.useState(false);

  const load = React.useCallback(async () => {
    const seq=++requestSequence.current;setRefreshing(true);
    try{const {ok,data}=await request<Stats>("/api/admin/stats?period="+period);if(seq!==requestSequence.current)return;if(!ok)throw Error("Unavailable");setStats(data);setError(false);}catch{if(seq===requestSequence.current)setError(true);}finally{if(seq===requestSequence.current)setRefreshing(false);}
  }, [period,request]);

  React.useEffect(() => {
    void load();
    const t = window.setInterval(() => {if(document.visibilityState==="visible")void load();}, 60_000);
    return () => {window.clearInterval(t);requestSequence.current++;};
  }, [load]);

  if(error) return <div className="rounded-xl border p-6">Business data could not be loaded. <button className="underline" onClick={()=>void load()}>Retry</button></div>;
  if (!stats || String(stats.period.days||"all")!==period) return <p role="status" className="py-12 text-center text-muted-foreground">Loading business overview…</p>;

  const intelligence=stats.intelligence;
  const allowed=(id:string)=>!allowedTargets||allowedTargets.includes(id);
  const go=(id:string,status="all",query="")=>{if(allowed(id))onNavigate(id,status,query);};
  const periodGo=(id:string)=>{const date=(d:number)=>new Date(d+19800000).toISOString().slice(0,10);go(id,"period",(stats.period.from?date(+new Date(stats.period.from)):"")+","+date(+new Date(stats.period.to)-1));};
  const change=stats.period.days&&stats.period.previousGross>0?(stats.kpis.grossSales/stats.period.previousGross-1)*100:null;
  const kpis = [
    { label: "Confirmed order value", value: rupees(stats.kpis.grossSales), icon: IndianRupee, target:"reports", detail:change===null?"No comparable baseline":`${change>=0?"+":""}${change.toFixed(1)}% vs previous period` },
    {label:"Recorded gross collections",value:intelligence?rupees(intelligence.recordedCollections):"Not available",icon:Landmark,target:"payments"},
    {label:"Average confirmed order",value:intelligence?.averageOrder!=null?rupees(intelligence.averageOrder):"—",icon:ShoppingBasket,target:"reports"},
    { label: "Order value minus period refunds", value: rupees(stats.kpis.netSales), icon: Landmark, target:"reports" },
    { label: "Total Orders", value: String(stats.kpis.totalOrders), icon: ShoppingBasket, target:"orders" },
    { label: "Active customers · current", value: String(stats.kpis.customers), icon: Users, target:"customers" },
    { label: "Pending fulfilment · current", value: String(stats.kpis.pendingOrders), icon: PackageCheck, target:"fulfilment",status:"pending_fulfilment" },
    { label: "Refund Amount", value: rupees(stats.kpis.refundAmount), icon: Undo2, target:"refunds" },
    { label: "Active products · current", value: String(stats.kpis.activeProducts), icon: Package, target:"products" },
    { label: "Low-stock packs · current", value: String(stats.kpis.lowStockSkus), icon: AlertTriangle, target:"inventory-intelligence",status:"low_stock" },
    { label: "Unreconciled gross · current", value: rupees(stats.kpis.pendingSettlements), icon: Landmark,target:"payments",status:"unreconciled" },
    { label: "Coupon uses · lifetime", value: String(stats.kpis.couponUsage), icon: Percent, target:"coupons" },
  ];

  const actions = [
    { label: "New orders", value: stats.actionRequired.newOrders, tone: "gold", target:"orders",status:"placed" },
    { label: "Low-stock packs", value: stats.actionRequired.lowStock, tone: "red",target:"inventory-intelligence",status:"low_stock" },
    { label: "Return requests", value: stats.actionRequired.returnRequests, tone: "gold",target:"returns",status:"requested" },
    { label: "Pending refunds", value: stats.actionRequired.pendingRefunds, tone: "gold",target:"refunds",status:"open_queue" },
    { label: "Support tickets", value: stats.actionRequired.supportTickets, tone: "gold",target:"tickets",status:"open_queue" },
    { label: "Payment exceptions", value: stats.actionRequired.paymentExceptions, tone: "red",target:"payments",status:"failed" },
    {label:"Ready for courier",value:stats.statusBreakdown.ready??0,tone:"gold",target:"fulfilment",status:"ready"},
    {label:"Delivery exceptions",value:(stats.statusBreakdown.delivery_failed??0)+(stats.statusBreakdown.returned_to_origin??0)+(stats.statusBreakdown.partially_delivered??0),tone:"red",target:"fulfilment",status:"exceptions"},
    {label:"Overdue deliveries",value:stats.actionRequired.overdue,tone:"red",target:"fulfilment",status:"overdue"},
    {label:"Unfulfilled over 48 hours",value:stats.actionRequired.stalePacking,tone:"gold",target:"fulfilment",status:"stale_packing"},
  ];

  const amount=(n:number)=>rupees(n/100);
  return (
    <div className="space-y-4">
      <section className="rd15-filter-panel rounded-xl border bg-card px-4 py-3"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold text-forest">Reporting period</p><p aria-live="polite" className="mt-1 text-xs font-medium text-foreground">{stats.period.days?`Last ${stats.period.days} calendar days (IST)`:"All time (IST)"}</p><p className="mt-1 text-xs text-muted-foreground">{demo?"Fictional demonstration figures":"Database-backed figures"} · IST · operational queues and stock are current{stats.intelligence?.asOf?" · As of "+new Date(stats.intelligence.asOf).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}):""}{refreshing?" · Refreshing…":""}</p></div><div className="flex flex-wrap items-center gap-1.5"><div className="flex flex-wrap gap-1 rounded-lg border bg-secondary/50 p-1">{[["7","7 days"],["30","30 days"],["90","90 days"],["all","All time"]].map(([id,label])=><button key={id} type="button" aria-pressed={period===id} onClick={()=>setPeriod(id)} className={"rounded-md px-3 py-1.5 text-xs font-medium "+(period===id?"bg-[#176b62] text-white":"text-foreground hover:bg-card")}>{label}</button>)}</div><button type="button" onClick={()=>void load()} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-xs font-medium"><RefreshCw className="h-3.5 w-3.5"/>Refresh</button></div></div>{stats.period.days>0&&<p className="mt-2 text-xs text-muted-foreground">Previous equivalent period: confirmed order value {rupees(stats.period.previousGross)} · {stats.period.previousOrders} confirmed orders</p>}</section>
      <section aria-label="Dashboard measurement scope" className="rounded-lg border bg-card p-3 text-xs text-muted-foreground"><strong className="text-foreground">How to read this dashboard:</strong> order value uses order creation date and excludes cancelled, failed and payment-pending orders (includes placed COD orders). Collections and completed refunds use their own transaction dates. Current queues, stock and lifetime coupon use do not change with the reporting period. Order value less refunds is not profit.</section>
      {/* All twelve measures remain visible; lead with financial and operating priorities. */}
      <div className="rd15-kpi-grid grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">{[0,1,4,2,6,9,3,5,7,8,10,11].map(index=>{const k=kpis[index];return <button key={k.label} type="button" className="rd15-kpi min-w-0 rounded-lg border bg-card p-3 text-left transition-colors enabled:hover:border-[#78a99d] disabled:cursor-default focus-visible:outline-2 focus-visible:outline-offset-2" disabled={!allowed(k.target)} onClick={()=>k.target==="reports"||k.label==="Total Orders"?periodGo(k.target):go(k.target,("status" in k?k.status:undefined)??"all")}><div className="flex items-start justify-between gap-1"><p className="text-xs font-medium leading-snug text-muted-foreground">{k.label}</p><k.icon className="h-4 w-4 shrink-0 text-[#176b62]" aria-hidden/></div><p className="mt-2 break-words text-lg font-semibold leading-tight tracking-tight tabular-nums text-forest sm:text-xl">{k.value}</p>{"detail" in k&&<p className="mt-1 text-[10px] leading-tight text-muted-foreground">{k.detail}</p>}</button>;})}</div>

      {stats.kpis.totalOrders===0&&<p className="rounded-lg border bg-card p-3 text-sm text-muted-foreground" role="status">No orders recorded in this reporting period. Sales charts will populate as genuine orders arrive.</p>}
      <div className="grid gap-3 lg:grid-cols-2">{stats.stock&&<Card className="rounded-lg"><CardHeader><CardTitle className="text-base">Online stock health · current</CardTitle></CardHeader><CardContent className="grid grid-cols-3 gap-2 text-sm">{[{label:"Sellable units",value:stats.stock.sellable,status:"all"},{label:"Expires in 30 days",value:stats.stock.expiring,status:"expiring"},{label:"Expired units",value:stats.stock.expired,status:"expired"}].map(x=><button type="button" key={x.label} disabled={!allowed("inventory-intelligence")} onClick={()=>go("inventory-intelligence",x.status)} className="rounded border p-2 text-left"><span className="block text-xs text-muted-foreground">{x.label}</span><strong className="block text-xl tabular-nums">{x.value}</strong></button>)}</CardContent></Card>}{stats.margin&&<Card className="rounded-lg"><CardHeader><CardTitle className="text-base">Delivered merchandise margin · selected period</CardTitle></CardHeader><CardContent className="space-y-2 text-sm"><p className="text-2xl font-semibold tabular-nums">{stats.margin.marginPaise===null?"Not established":amount(stats.margin.marginPaise)}</p><p className="text-xs text-muted-foreground">{stats.margin.deliveredOrders} delivered orders · {stats.margin.units-stats.margin.missingUnits}/{stats.margin.units} units with historical cost evidence. Tax-inclusive merchandise list value less historical pack cost; excludes discounts, refunds, replacements, shipping, fees and overhead. This is not realised profit.</p><button type="button" disabled={!allowed("profitability")} onClick={()=>go("profitability")} className="rounded border px-3 py-1.5 text-xs">Open margins & expenses</button></CardContent></Card>}</div>
      {intelligence&&<div className="grid gap-3 xl:grid-cols-3"><Card className="rounded-lg xl:col-span-2"><CardHeader className="pb-2"><CardTitle className="text-base">Daily confirmed {trend==="value"?"order value":"order count"} · {stats.period.days||90} days{!stats.period.days?" (latest 90 days only)":""}</CardTitle><div className="flex flex-wrap items-end justify-between gap-2"><label className="text-xs text-muted-foreground">Trend measure<select className="ml-2 rounded border bg-card p-1.5 text-foreground" value={trend} onChange={e=>setTrend(e.target.value as typeof trend)}><option value="value">Order value</option><option value="orders">Order count</option></select></label><button type="button" aria-expanded={showTrendData} className="rounded border px-2 py-1.5 text-xs" onClick={()=>setShowTrendData(v=>!v)}>{showTrendData?"Hide trend data":"Show trend data"}</button></div></CardHeader><CardContent><div className="h-72 min-w-0"><ResponsiveContainer width="100%" height="100%"><AreaChart data={intelligence.daily}><CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#e2e8f0"/><XAxis dataKey="date" tick={{fontSize:10}} tickFormatter={v=>String(v).slice(5)}/><YAxis tick={{fontSize:10}} allowDecimals={trend==="value"}/><Tooltip formatter={v=>trend==="value"?rupees(Number(v)):Number(v).toLocaleString("en-IN")}/><Area dataKey={trend} name={trend==="value"?"Order value":"Confirmed orders"} stroke="#176b62" fill="#b7dcd4" isAnimationActive={false}/></AreaChart></ResponsiveContainer></div>{showTrendData&&<div className="max-h-64 overflow-auto"><table className="w-full text-xs"><caption className="text-left font-medium">Daily trend evidence</caption><thead><tr><th className="p-2 text-left" scope="col">Date (IST)</th><th scope="col" className="p-2 text-right">Orders</th><th scope="col" className="p-2 text-right">Order value</th></tr></thead><tbody>{intelligence.daily.map(d=><tr className="border-t" key={d.date}><td className="p-2">{d.date}</td><td className="p-2 text-right tabular-nums">{d.orders}</td><td className="p-2 text-right tabular-nums">{rupees(d.value)}</td></tr>)}</tbody></table></div>}</CardContent></Card>{/* action required */}
        <Card className="rounded-xl border-border/70 bg-card shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold text-forest">Action required</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {actions.map((a) => (
              <button type="button" disabled={!allowed(a.target)} onClick={()=>go(a.target,a.status??"all")}
                key={a.label}
                className="flex w-full items-center justify-between rounded-md border border-transparent bg-secondary/40 px-2 py-1.5 text-left text-xs hover:border-leaf"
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
        </Card></div>}
      {intelligence&&<div className="grid gap-3 lg:grid-cols-2">{[{title:"Top products · booked merchandise before refunds",data:intelligence.products,target:"reports"},{title:"Top cities · confirmed order value",data:intelligence.cities,target:"orders"}].map(c=><Card key={c.title} className="rounded-lg"><CardHeader className="pb-2"><CardTitle className="flex items-center justify-between text-base">{c.title}<button type="button" aria-label={"Open "+c.title} disabled={!allowed(c.target)} onClick={()=>periodGo(c.target)}><ArrowUpRight className="h-4 w-4"/></button></CardTitle></CardHeader><CardContent>{c.data.length?<div className="h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={c.data.slice(0,6)} layout="vertical" margin={{left:8,right:12}}><CartesianGrid horizontal={false} strokeDasharray="3 3"/><XAxis type="number" tick={{fontSize:10}}/><YAxis type="category" dataKey="name" width={110} tick={{fontSize:10}}/><Tooltip formatter={v=>rupees(Number(v))}/><Bar dataKey="value" name="Value" fill="#32796e" radius={[0,3,3,0]} isAnimationActive={false}/></BarChart></ResponsiveContainer></div>:<p className="py-8 text-sm text-muted-foreground">No recorded activity.</p>}</CardContent></Card>)}</div>}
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
                <Bar dataKey="sales" fill="#176b62" radius={[6, 6, 0, 0]} maxBarSize={38} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="rounded-lg"><CardHeader><CardTitle className="text-base">Period snapshot</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">{[["Confirmed orders",intelligence?.confirmedOrders??stats.kpis.totalOrders],["Cancelled orders",stats.kpis.cancelledOrders],["Recorded collections",intelligence?rupees(intelligence.recordedCollections):"—"],["Refunds processed",rupees(stats.kpis.refundAmount)]].map(([label,value])=><div key={label} className="flex justify-between gap-2 border-b pb-2"><span>{label}</span><strong className="tabular-nums">{value}</strong></div>)}{intelligence&&<p className="text-xs text-muted-foreground">As of {new Date(intelligence.asOf).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST. Collections use collection date, not order date.</p>}</CardContent></Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">{[{title:"Order lifecycle · current",data:Object.entries(stats.statusBreakdown).map(([name,value])=>({name:name.replaceAll("_"," "),value})),currency:false},{title:"Sales channels · selected period",data:stats.channelSeries??[],currency:true},{title:"Recorded collections · selected period",data:stats.collectionSeries??[],currency:true}].map(chart=><Card key={chart.title} className="rounded-xl"><CardHeader><CardTitle className="text-base">{chart.title}</CardTitle></CardHeader><CardContent>{chart.data.some(d=>d.value>0)?<div className="h-64"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={chart.data} dataKey="value" nameKey="name" innerRadius={45} outerRadius={78} isAnimationActive={false}>{chart.data.map((d,i)=><Cell key={d.name} aria-label={d.name+": "+(chart.currency?rupees(d.value):d.value)} fill={["#176b62","#416b99","#a87b36","#427f8c","#9b5542","#8796a3"][i%6]}/>)}</Pie><Tooltip formatter={v=>chart.currency?rupees(Number(v)):Number(v)}/><Legend wrapperStyle={{fontSize:12}} formatter={value=><span className="text-forest">{value}</span>}/></PieChart></ResponsiveContainer></div>:<p className="py-12 text-center text-sm text-muted-foreground">No recorded activity in this view.</p>}</CardContent></Card>)}</div>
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
                <button type="button" disabled={!allowed("inventory-intelligence")} onClick={()=>go("inventory-intelligence","low_stock")} key={i} className="flex w-full items-center justify-between gap-2 text-left enabled:hover:underline">
                  <span className="truncate text-forest/85">
                    {s.product} · {s.pack}
                  </span>
                  <span className={`font-bold tabular-nums ${s.stock === 0 ? "text-destructive" : "text-gold-dark"}`}>
                    {s.stock}
                  </span>
                </button>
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
            {stats.recentOrders.length===0&&<p className="text-sm text-muted-foreground">No orders recorded yet.</p>}
            {stats.recentOrders.map((o) => (
              <button type="button" disabled={!allowed("orders")} onClick={()=>go("orders","all",o.orderNo)} key={o.id} className="flex w-full items-center justify-between gap-2 text-left text-sm hover:underline">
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
