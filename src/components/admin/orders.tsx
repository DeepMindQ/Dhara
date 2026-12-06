"use client";

// Order management (Section 2/3): searchable, filterable, paginated order
// table with a full detail dialog — lifecycle transitions, tracking entry,
// admin cancellation, invoices, payments, returns and refunds per order.
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShipmentTracking } from "@/components/shipment-tracking";
import { Truck, FileText, Ban, Package, Printer } from "lucide-react";
import { StatusChip, Toolbar, Pager, EmptyRow, Loading, api, rupees, fmtDate } from "./shared";

type AdminOrder = {
  id: string;
  source?:string;
  orderNo: string;
  customerName: string;
  phone: string;
  email?: string | null;
  city: string;
  pincode: string;
  address: string;
  notes?: string | null;
  couponCode?: string | null;
  subtotal: number;
  shipping: number;
  discount: number;
  taxTotal: number;
  total: number;
  status: string;
  paymentMethod: string;
  trackingNumber?: string | null;
  courier?: string | null;
  expectedDelivery?: string | null;
  cancelReason?: string | null;
  invoiceNo?: string | null;
  createdAt: string;
  updatedAt?:string;
  packingEvidence?:string|null;
  dispatchedAt?:string|null;
  deliveredAt?:string|null;
  handoverReference?:string|null;
  deliveryReference?:string|null;
  events?:{id:string;kind:string;status:string;actorName:string;detail:string|null;createdAt:string}[];
  items: { name: string; packLabel: string; qty: number; unitPrice: number; lineTotal: number; sku?: string | null; qtyReturned: number }[];
  payments: { id: string; method: string; status: string; gatewayPaymentId?: string | null; gatewayOrderId?: string | null; amount: number; charges?: number | null; netSettlement?: number | null; settlementDate?: string | null; settlementRef?: string | null; reconciled: boolean }[];
  returnRequests?: { returnNo: string; type: string; status: string; refundable: number }[];
  refunds?: { refundNo: string; amount: number; status: string }[];
  user?: { name: string; email: string; phone: string; isActive: boolean } | null;
};

const ORDER_STATUSES = [
  "payment_pending",
  "placed",
  "confirmed",
  "processing",
  "ready",
  "shipped",
  "out_for_delivery",
  "delivered",
  "payment_failed",
  "cancelled",
  "delivery_failed",
  "returned_to_origin",
  "partially_delivered",
  "returned",
] as const;

export function OrdersTab({initialStatus="all",initialQuery="",initialFrom="",initialTo="",fulfilment=false,canManage=true}:{initialStatus?:string;initialQuery?:string;initialFrom?:string;initialTo?:string;fulfilment?:boolean;canManage?:boolean}={}) {
  const [rows, setRows] = React.useState<AdminOrder[]>([]);
  const [total, setTotal] = React.useState(0);
  const [q, setQ] = React.useState(initialQuery);
  const [status, setStatus] = React.useState(initialStatus==="all"&&fulfilment?"ready":initialStatus);
  const [from, setFrom] = React.useState(initialFrom);
  const [to, setTo] = React.useState(initialTo);
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [error,setError]=React.useState(false);
  const listSequence=React.useRef(0);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<AdminOrder | null>(null);
  const [transitions, setTransitions] = React.useState<string[]>([]);
  const [selected,setSelected]=React.useState<string[]>([]);
  const [scan,setScan]=React.useState("");
  const [source,setSource]=React.useState("");const [payment,setPayment]=React.useState("");const [sort,setSort]=React.useState("-createdAt");
  const [columns,setColumns]=React.useState({items:true,payment:true,placed:true});
  type View={name:string;status:string;source:string;payment:string;sort:string;columns:typeof columns};
  const [views,setViews]=React.useState<View[]>([]);
  const storageKey="dhara-order-views-v1";
  React.useEffect(()=>{try{const data=JSON.parse(localStorage.getItem(storageKey)??"[]");if(Array.isArray(data))setViews(data.filter(v=>typeof v.name==="string"&&typeof v.status==="string"&&v.columns).slice(0,12));}catch{}},[]);
  const saveView=()=>{const name=window.prompt("Name this order view")?.trim().slice(0,40);if(!name)return;const next=[...views.filter(v=>v.name!==name),{name,status,source,payment,sort,columns}].slice(-12);setViews(next);try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{toast.error("Browser storage unavailable");}};
  const loadView=(name:string)=>{const view=views.find(v=>v.name===name);if(!view)return;setQ("");setFrom("");setTo("");setStatus(view.status);setSource(view.source);setPayment(view.payment);setSort(view.sort);setColumns(view.columns);setPage(1);};
  const pageSize = 20;
  const printEligible=(o:AdminOrder)=>!["cancelled","payment_pending","payment_failed"].includes(o.status);
  const selectedRows=rows.filter(r=>selected.includes(r.id));
  const printSelected=(kind:string,size="a4")=>{const ids=selected.filter(id=>rows.some(r=>r.id===id));if(canManage&&!loading&&!error&&ids.length&&selectedRows.every(printEligible)&&(kind!=="manifest"||selectedRows.every(o=>o.trackingNumber&&o.courier)))window.open("/api/admin/fulfilment/print?kind="+kind+"&size="+size+"&ids="+encodeURIComponent(ids.join(",")),"_blank","noopener,noreferrer");};

  const load = React.useCallback(async () => {
    const seq=++listSequence.current;setLoading(true);setError(false);
    const url = `/api/admin/orders?q=${encodeURIComponent(q)}&status=${status}&from=${from}&to=${to}&page=${page}&pageSize=${pageSize}&source=${source}&payment=${payment}&sort=${sort}`;
    try {const {ok,data}=await api<{orders:AdminOrder[];total:number}>(url);if(seq!==listSequence.current)return;if(!ok)throw Error("Unavailable");setRows(data.orders??[]);setTotal(data.total??0);setError(false);}catch{if(seq===listSequence.current)setError(true);}finally{if(seq===listSequence.current)setLoading(false);}
  }, [q, status, from, to, page,source,payment,sort]);

  React.useEffect(()=>{setSelected([]);},[q,status,from,to,page,source,payment,sort]);
  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), q ? 300 : 0);
    return () => {window.clearTimeout(t);listSequence.current++;};
  }, [load, q]);

  React.useEffect(() => {
    if (!openId) return setDetail(null);
    let alive=true;
    void (async()=>{try{const {ok,data}=await api<{order:AdminOrder;transitions:string[]}>(`/api/admin/orders/${openId}`);if(!alive)return;if(!ok)throw Error();setDetail(data.order);setTransitions(data.transitions??[]);}catch{if(alive){toast.error("Order details unavailable");setOpenId(null);}}})();
    return()=>{alive=false;};
  }, [openId]);

  const openDetail = (o: AdminOrder) => {setDetail(null);setOpenId(o.id);};

  return (
    <div className="space-y-4">
      {fulfilment&&<div className="rounded-xl border bg-card p-4"><h2 className="text-lg font-semibold text-forest">Online order fulfilment</h2><p className="mt-1 text-sm text-muted-foreground">Pick, pack, print and record the courier handover. Tracking movement is checked on the courier website; delivery status is updated here from courier evidence.</p><div className="mt-3 flex flex-wrap gap-2">{[["confirmed","Pick"],["processing","Pack"],["ready","Ready to dispatch"],["shipped","Dispatched"],["out_for_delivery","Out for delivery"],["exceptions","Exceptions"],["delivered","Delivered"]].map(([id,label])=><Button key={id} size="sm" variant={status===id?"default":"outline"} aria-pressed={status===id} onClick={()=>{setStatus(id);setPage(1);}}>{label}</Button>)}</div></div>}
      {fulfilment&&<form className="rd15-filter-panel flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3" onSubmit={e=>{e.preventDefault();if(scan.trim()){setQ(scan.trim());setStatus("all");setSource("");setPayment("");setFrom("");setTo("");setPage(1);setScan("");}}}><Input className="max-w-xs" aria-label="Scan internal order barcode" value={scan} onChange={e=>setScan(e.target.value)} placeholder="Scan or enter order reference"/><Button type="submit" disabled={!scan.trim()}>Find scanned order</Button><span className="text-xs text-muted-foreground">Keyboard-wedge barcode scanner or manual entry.</span></form>}
      <Toolbar
        q={q}
        setQ={v=>{setQ(v);setPage(1);}}
        placeholder="Search order, customer, phone, invoice, AWB…"
        statuses={[...ORDER_STATUSES,"pending_fulfilment","exceptions","overdue","stale_packing"]}
        status={status}
        setStatus={v=>{setStatus(v);setPage(1);}}
        from={from}
        setFrom={v=>{setFrom(v);setPage(1);}}
        to={to}
        setTo={v=>{setTo(v);setPage(1);}}
        extra={
          <Button size="sm" variant="outline" className="rounded-full" onClick={() => void load()}>
            Refresh
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3"><select aria-label="Sales channel" className="rounded-md border bg-background p-2 text-sm" value={source} onChange={e=>{setSource(e.target.value);setPage(1);}}><option value="">All channels</option>{["website","phone","whatsapp","walk_in"].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select><select aria-label="Payment method" className="rounded-md border bg-background p-2 text-sm" value={payment} onChange={e=>{setPayment(e.target.value);setPage(1);}}><option value="">All payment types</option>{["cod","upi","razorpay"].map(s=><option key={s} value={s}>{s.toUpperCase()}</option>)}</select><select aria-label="Sort orders" className="rounded-md border bg-background p-2 text-sm" value={sort} onChange={e=>{setSort(e.target.value);setPage(1);}}><option value="-createdAt">Newest first</option><option value="createdAt">Oldest first</option><option value="-total">Highest value</option><option value="total">Lowest value</option></select><Button size="sm" variant="outline" onClick={saveView}>Save view</Button><select aria-label="Saved views" value="" className="rounded-md border bg-background p-2 text-sm" onChange={e=>loadView(e.target.value)}><option value="">Saved views</option>{views.map(v=><option key={v.name} value={v.name}>{v.name}</option>)}</select><details className="text-xs"><summary className="cursor-pointer">Columns</summary>{(Object.keys(columns) as (keyof typeof columns)[]).map(k=><label key={k} className="flex items-center gap-1"><input type="checkbox" checked={columns[k]} onChange={e=>setColumns(prev=>({...prev,[k]:e.target.checked}))}/>{k}</label>)}</details></div>
      {canManage&&<div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3"><Printer className="h-4 w-4 text-leaf-dark"/><span className="text-sm font-medium">{selected.filter(id=>rows.some(r=>r.id===id)).length} selected</span>{[["label","a4","A4 labels"],["label","thermal","4 × 6 labels"],["packing","a4","Packing slips"],["picking","a4","Picking slips"],["manifest","a4","Manifest"]].map(([kind,size,label])=><Button key={label} size="sm" variant="outline" disabled={loading||error||!selectedRows.length||!selectedRows.every(printEligible)||(kind==="manifest"&&!selectedRows.every(o=>o.trackingNumber&&o.courier))} onClick={()=>printSelected(kind,size)}>{label}</Button>)}{selectedRows.some(o=>!printEligible(o))&&<p className="text-xs text-destructive">Remove cancelled or unpaid online orders before printing.</p>}</div>}
      {error ? <div className="rounded-xl border p-6">Orders could not be loaded. <button className="underline" onClick={()=>void load()}>Retry</button></div> : loading ? (
        <Loading />
      ) : (
        <>
          <div className="rd15-register min-w-0 overflow-x-auto rounded-xl border border-border/70 bg-card shadow-sm">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="p-3"><input type="checkbox" aria-label="Select all visible orders" disabled={!canManage} checked={rows.length>0&&rows.every(r=>selected.includes(r.id))} onChange={e=>setSelected(e.target.checked?rows.map(r=>r.id):[])}/></th>
                  <th className="px-4 py-2.5">Order</th>
                  <th className="px-4 py-2.5">Customer</th>
                  {columns.items&&<th className="px-4 py-2.5">Items</th>}
                  <th className="px-4 py-2.5 text-right">Total</th>
                  {columns.payment&&<th className="px-4 py-2.5">Payment</th>}
                  <th className="px-4 py-2.5">Status</th>
                  {columns.placed&&<th className="px-4 py-2.5">Placed</th>}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <EmptyRow colSpan={5+Object.values(columns).filter(Boolean).length} text="No orders match these filters." />
                ) : (
                  rows.map((o) => (
                    <tr
                      key={o.id}
                      onClick={() => openDetail(o)}
                      className="cursor-pointer border-b border-border/40 last:border-0 hover:bg-secondary/30"
                    >
                      <td className="p-3" onClick={e=>e.stopPropagation()}><input type="checkbox" aria-label={"Select "+o.orderNo} disabled={!canManage} checked={selected.includes(o.id)} onChange={e=>setSelected(prev=>e.target.checked?[...prev,o.id]:prev.filter(id=>id!==o.id))}/></td>
                      <td className="px-4 py-2.5"><button className="font-semibold text-forest hover:underline" onClick={e=>{e.stopPropagation();openDetail(o);}}>{o.orderNo}</button>{o.source&&o.source!=="website"&&<p className="text-xs text-muted-foreground">{o.source.replaceAll("_"," ")}</p>}{o.trackingNumber&&<p className="text-xs text-muted-foreground">AWB {o.trackingNumber}</p>}</td>
                      <td className="px-4 py-2.5">
                        <span className="text-forest/90">{o.customerName}</span>
                        <span className="ml-1 text-xs text-muted-foreground">· {o.city}</span>
                      </td>
                      {columns.items&&<td className="px-4 py-2.5 tabular-nums text-forest/80">{o.items.reduce((n,i)=>n+i.qty,0)}</td>}
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-forest">
                        {rupees(o.total)}
                      </td>
                      {columns.payment&&<td className="px-4 py-2.5">
                        <StatusChip status={o.payments[0]?.status ?? "pending"} />
                        <span className="ml-1.5 text-xs uppercase text-muted-foreground">{o.paymentMethod}</span>
                      </td>}
                      <td className="px-4 py-2.5">
                        <StatusChip status={o.status} />
                      </td>
                      {columns.placed&&<td className="px-4 py-2.5 text-xs text-muted-foreground">{fmtDate(o.createdAt)}</td>}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={pageSize} total={total} onPage={setPage} />
        </>
      )}

      {detail && (
        <OrderDetail
          order={detail}
          transitions={canManage?transitions:[]}
          canManage={canManage}
          onClose={() => setOpenId(null)}
          onChanged={() => {
            void load();
          }}
        />
      )}
    </div>
  );
}

function OrderDetail({
  order,
  transitions,
  canManage,
  onClose,
  onChanged,
}: {
  order: AdminOrder;
  transitions: string[];
  canManage:boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [saveError,setSaveError]=React.useState("");
  const trackingEditable=canManage&&["placed","confirmed","processing","ready"].includes(order.status);
  const canCancel=canManage&&["payment_pending","payment_failed","placed","confirmed","processing","ready"].includes(order.status)&&!order.payments.some(p=>["success","refunded","partially_refunded"].includes(p.status));

  const [tracking, setTracking] = React.useState(order.trackingNumber ?? "");
  const awbValid=/^[A-Za-z0-9][A-Za-z0-9-]{2,39}$/.test(tracking.trim());
  const [courier, setCourier] = React.useState(order.courier ?? "Xpressbees");
  const [eta, setEta] = React.useState(order.expectedDelivery?new Date(+new Date(order.expectedDelivery)+19800000).toISOString().slice(0,10):"");
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const priorPacking=React.useMemo(()=>{try{return JSON.parse(order.packingEvidence??"null");}catch{return null;}},[order.packingEvidence]);
  const [checks,setChecks]=React.useState([!!priorPacking?.itemsVerified,!!priorPacking?.conditionVerified,!!priorPacking?.labelAttached]);
  const [grams,setGrams]=React.useState(String(priorPacking?.weightGrams??""));
  const [handover,setHandover]=React.useState("");
  const [delivery,setDelivery]=React.useState("");
  const [exception,setException]=React.useState("");
  const packing={itemsVerified:checks[0],conditionVerified:checks[1],labelAttached:checks[2],weightGrams:Number(grams)};
  const packingValid=checks.every(Boolean)&&Number.isInteger(Number(grams))&&Number(grams)>0&&Number(grams)<=100000;
  const [cancelReason, setCancelReason] = React.useState("");

  const patch = async (body: Record<string, unknown>, okMsg: string) => {
    if(!canManage||busy)return;setBusy(true);setSaveError("");
    try{const { ok, data } = await api<{ error?: string }>(`/api/admin/orders/${order.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({...body,...(order.updatedAt?{expectedUpdatedAt:order.updatedAt}:{})}),
    });
    if (ok) {
      toast.success(okMsg);
      onClose();
      onChanged();
    } else {
      setSaveError(data.error ?? "Update failed");
    }
    }catch{setSaveError("Connection interrupted. Close and reopen the order to verify whether the update was saved before retrying.");}finally{setBusy(false);}
  };

  return (
    <Dialog open onOpenChange={(o) => {if(!o&&!busy)onClose();}}>
      <DialogContent className="rd15-editor max-h-[92vh] max-w-2xl overflow-y-auto rounded-2xl bg-background" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 font-display text-xl text-forest">
            {order.orderNo}
            <StatusChip status={order.status} />
            {order.invoiceNo && (
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold text-forest/70">
                {order.invoiceNo}
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        {saveError&&!cancelOpen&&<p role="alert" className="sticky top-0 z-10 rounded border bg-card p-3 text-sm text-destructive">{saveError}</p>}
        {!canManage&&<p role="status" className="text-sm text-muted-foreground">Read-only order access.</p>}
        <div className="space-y-4 text-sm">
          {/* customer + delivery */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border/70 bg-secondary/30 p-3">
              <p className="font-semibold text-forest">Customer</p>
              <p className="mt-1 text-forest/85">
                {order.customerName} · {order.phone}
                {order.email && (
                  <>
                    <br />
                    {order.email}
                  </>
                )}
              </p>
              {order.user && (
                <p className="mt-1 text-xs text-muted-foreground">
                  account {order.user.isActive ? "active" : "BLOCKED"} · joined via dashboard
                </p>
              )}
            </div>
            <div className="rounded-xl border border-border/70 bg-secondary/30 p-3">
              <p className="font-semibold text-forest">Deliver to</p>
              <p className="mt-1 text-forest/85">
                {order.address}
                <br />
                {order.city} — {order.pincode}
              </p>
              {order.notes && <p className="mt-1 text-xs text-muted-foreground">note: {order.notes}</p>}
            </div>
          </div>

          {canManage&&!["cancelled","payment_pending","payment_failed"].includes(order.status)&&<div className="flex flex-wrap gap-2 rounded-xl border bg-card p-3"><p className="w-full text-xs font-semibold uppercase tracking-wider text-muted-foreground">Print centre</p>{[["label","a4","A4 address label"],["label","thermal","4 × 6 address label"],["picking","a4","Picking slip"],["packing","a4","Packing slip"]].map(([kind,size,label])=><Button key={label} asChild size="sm" variant="outline"><a href={"/api/admin/fulfilment/print?kind="+kind+"&size="+size+"&ids="+encodeURIComponent(order.id)} target="_blank" rel="noreferrer"><Printer className="mr-1 h-3.5 w-3.5"/>{label}</a></Button>)}</div>}
          {/* items */}
          <div className="rounded-xl border border-border/70 bg-secondary/30 p-3">
            <p className="font-semibold text-forest">Items</p>
            <ul className="mt-1.5 space-y-1">
              {order.items.map((i, idx) => (
                <li key={idx} className="flex justify-between gap-2 text-forest/85">
                  <span>
                    {i.name} <span className="text-muted-foreground">({i.packLabel}{i.sku ? ` · ${i.sku}` : ""})</span> × {i.qty}
                    {i.qtyReturned > 0 && (
                      <span className="ml-1 text-xs text-destructive">({i.qtyReturned} returned)</span>
                    )}
                  </span>
                  <span className="tabular-nums">{rupees(i.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 space-y-0.5 border-t border-border/60 pt-2 text-forest/80">
              <div className="flex justify-between"><span>Subtotal (tax incl.)</span><span>{rupees(order.subtotal)}</span></div>
              {order.shipping > 0 && <div className="flex justify-between"><span>Shipping</span><span>{rupees(order.shipping)}</span></div>}
              {order.discount > 0 && (
                <div className="flex justify-between text-coral">
                  <span>Discount{order.couponCode ? ` (${order.couponCode})` : ""}</span>
                  <span>− {rupees(order.discount)}</span>
                </div>
              )}
              {order.taxTotal > 0 && (
                <div className="flex justify-between text-muted-foreground"><span>of which GST</span><span>{rupees(order.taxTotal)}</span></div>
              )}
              <div className="flex justify-between pt-1 font-bold text-forest"><span>Total</span><span>{rupees(order.total)}</span></div>
            </div>
          </div>

          {/* payments */}
          <div className="rounded-xl border border-border/70 bg-secondary/30 p-3">
            <p className="font-semibold text-forest">Payments</p>
            {order.payments.map((p) => (
              <div key={p.id} className="mt-1.5 flex flex-wrap items-center gap-2 text-forest/85">
                <StatusChip status={p.status} />
                <span className="uppercase text-xs text-muted-foreground">{p.method}</span>
                <span className="tabular-nums">{rupees(p.amount)}</span>
                {p.gatewayPaymentId && (
                  <span className="font-mono text-xs text-muted-foreground">{p.gatewayPaymentId}</span>
                )}
                {p.reconciled ? (
                  <span className="rounded-full bg-leaf/15 px-2 py-0.5 text-xs font-bold text-leaf-dark">reconciled</span>
                ) : p.status === "success" ? (
                  <span className="rounded-full bg-gold/15 px-2 py-0.5 text-xs font-bold text-gold-dark">settlement pending</span>
                ) : null}
              </div>
            ))}
          </div>

          {/* returns & refunds on this order */}
          {(order.returnRequests?.length || order.refunds?.length) && (
            <div className="rounded-xl border border-border/70 bg-secondary/30 p-3">
              <p className="font-semibold text-forest">Returns / refunds</p>
              {order.returnRequests?.map((r) => (
                <p key={r.returnNo} className="mt-1 text-forest/85">
                  {r.returnNo} · {r.type} · <StatusChip status={r.status} /> · {rupees(r.refundable)}
                </p>
              ))}
              {order.refunds?.map((r) => (
                <p key={r.refundNo} className="mt-1 text-forest/85">
                  {r.refundNo} · <StatusChip status={r.status} /> · {rupees(r.amount)}
                </p>
              ))}
            </div>
          )}

          {order.cancelReason && (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-forest/90">
              Cancelled: {order.cancelReason}
            </p>
          )}

          <section className="rounded-xl border bg-card p-4"><h3 className="font-semibold text-forest">Order 360 · recorded activity</h3><p className="text-xs text-muted-foreground">Created {fmtDate(order.createdAt)}. Only recorded events are shown; older orders may have incomplete history.</p>{order.dispatchedAt&&<p className="mt-2 text-xs">Dispatched {fmtDate(order.dispatchedAt)} · {order.handoverReference}</p>}{order.deliveredAt&&<p className="text-xs">Delivered {fmtDate(order.deliveredAt)} · {order.deliveryReference}</p>}<ol className="mt-3 space-y-2 border-l pl-4">{order.events?.map(event=><li key={event.id} className="text-sm"><StatusChip status={event.status}/> <span className="text-xs text-muted-foreground">{fmtDate(event.createdAt)} · {event.actorName} · {event.kind}</span>{event.detail&&<p className="text-xs">{event.detail}</p>}</li>)}</ol></section>
          {canManage&&["processing","ready"].includes(order.status)&&<section className="space-y-2 rounded-xl border bg-card p-4"><h3 className="font-semibold">Packing verification</h3>{order.packingEvidence&&<p className="text-xs text-leaf-dark">Packing evidence recorded.</p>}{["Product and batch quantities checked","Seal and packaging condition verified","Address label attached"].map((label,i)=><label key={label} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={checks[i]} onChange={e=>setChecks(prev=>prev.map((v,j)=>i===j?e.target.checked:v))}/>{label}</label>)}<Label htmlFor="parcel-weight">Parcel weight (grams)</Label><Input id="parcel-weight" type="number" min="1" max="100000" value={grams} onChange={e=>setGrams(e.target.value)}/><Button disabled={busy||!packingValid} onClick={()=>void patch({packing,...(order.status==="processing"?{status:"ready"}:{})},"Packing evidence recorded")}>{order.status==="processing"?"Verify packing & mark ready":"Save packing evidence"}</Button></section>}
          {transitions.includes("delivered")&&<section className="space-y-2 rounded-xl border p-3"><Label htmlFor="delivery-reference">Delivery confirmation (courier evidence reference)</Label><Input id="delivery-reference" value={delivery} onChange={e=>setDelivery(e.target.value)} placeholder="Courier delivery acknowledgement"/><Button disabled={busy||delivery.trim().length<3} onClick={()=>void patch({status:"delivered",deliveryReference:delivery},"Delivery confirmed")}>Confirm delivered</Button></section>}
          {transitions.some(t=>["delivery_failed","returned_to_origin","partially_delivered"].includes(t))&&<section className="space-y-2 rounded-xl border p-3"><Label htmlFor="delivery-exception">Delivery exception reason</Label><Textarea id="delivery-exception" maxLength={300} value={exception} onChange={e=>setException(e.target.value)}/><div className="flex flex-wrap gap-2">{transitions.filter(t=>["delivery_failed","returned_to_origin","partially_delivered"].includes(t)).map(t=><Button key={t} size="sm" variant="outline" disabled={busy||exception.trim().length<3} onClick={()=>void patch({status:t,exceptionReason:exception},"Exception recorded")}>{t.replaceAll("_"," ")}</Button>)}</div></section>}
          {/* lifecycle transitions */}
          {transitions.length > 0 && (
            <div>
              <p className="mb-1.5 font-semibold text-forest">Move order forward</p>
              <div className="flex flex-wrap gap-2">
                {transitions.filter(t=>!["shipped","returned","ready","delivered","delivery_failed","returned_to_origin","partially_delivered","cancelled","payment_failed"].includes(t)).map((t) => (
                  <Button
                    key={t}
                    size="sm"
                    disabled={busy}
                    className={`rounded-full ${
                      ["cancelled", "payment_failed"].includes(t)
                        ? "bg-destructive text-white hover:bg-destructive/90"
                        : "bg-leaf-dark text-cream hover:bg-leaf-dark/90"
                    }`}
                    onClick={() =>
                      void patch(
                        { status: t },
                        t === "cancelled" ? "Order cancelled" : `Marked as ${t.replace(/_/g, " ")}`
                      )
                    }
                  >
                    <Package className="mr-1 h-3.5 w-3.5" aria-hidden />
                    {t.replace(/_/g, " ")}
                  </Button>
                ))}
              </div>
            </div>
          )}

          <ShipmentTracking courier={order.courier} awb={order.trackingNumber}/>
          {/* tracking */}
          {trackingEditable?<div className="grid gap-2 rounded-xl border border-border/70 bg-secondary/30 p-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="order-courier" className="text-xs text-muted-foreground">Courier</Label>
              <Input
                className="mt-1 bg-card"
                id="order-courier" maxLength={40} value={courier}
                onChange={(e) => setCourier(e.target.value)}
                placeholder="Xpressbees"
              />
            </div>
            <div>
              <Label htmlFor="order-awb" className="text-xs text-muted-foreground">AWB / tracking no.</Label>
              <Input id="order-awb" maxLength={40} className="mt-1 bg-card" value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="1234…" />
            </div>
            <div>
              <Label htmlFor="order-eta" className="text-xs text-muted-foreground">Expected delivery</Label>
              <Input id="order-eta" type="date" className="mt-1 bg-card" value={eta} onChange={(e) => setEta(e.target.value)} />
            </div>
            <Button
              size="sm"
              className="rounded-full bg-leaf-dark text-cream sm:col-span-3"
              disabled={busy||!awbValid||!courier.trim()}
              onClick={() =>
                void patch(
                  { trackingNumber: tracking.trim(), courier: courier.trim(), expectedDelivery: eta ? new Date(eta+"T00:00:00+05:30").toISOString() : "" },
                  "Tracking saved & buyer notified"
                )
              }
            >
              <Truck className="mr-1 h-3.5 w-3.5" aria-hidden />
              Save tracking & notify buyer
            </Button>
            {transitions.includes("shipped")&&<div className="sm:col-span-3"><Label htmlFor="handover-reference">Courier handover reference</Label><Input id="handover-reference" value={handover} onChange={e=>setHandover(e.target.value)} placeholder="Pickup receipt / handover record"/></div>}
            {transitions.includes("shipped")&&<Button className="sm:col-span-3" disabled={busy||!awbValid||!courier.trim()||!order.packingEvidence||handover.trim().length<3} onClick={()=>{if(window.confirm("Confirm the packed parcel has been physically handed over to the courier?"))void patch({status:"shipped",handoverReference:handover,trackingNumber:tracking.trim(),courier:courier.trim(),expectedDelivery:eta?new Date(eta+"T00:00:00+05:30").toISOString():""},"Dispatch recorded");}}>Confirm courier handover</Button>}
          </div>:<p className="text-xs text-muted-foreground">Tracking is read-only after dispatch or when order editing is unavailable.</p>}

          {/* footer actions */}
          <div className="flex flex-wrap gap-2">
            {order.invoiceNo && (
              <Button asChild variant="outline" className="rounded-full border-leaf/40 text-leaf-dark">
                <a href={`/api/orders/${order.orderNo}/invoice`} target="_blank" rel="noreferrer">
                  <FileText className="mr-1 h-3.5 w-3.5" aria-hidden />
                  Invoice
                </a>
              </Button>
            )}
            {canCancel && (
              <Button
                variant="outline"
                size="sm"
                className="rounded-full border-destructive/30 text-destructive"
                onClick={() => {setSaveError("");setCancelOpen(true);}}
              >
                <Ban className="mr-1 h-3.5 w-3.5" aria-hidden />
                Cancel order
              </Button>
            )}
          </div>
        </div>

        {cancelOpen && (
          <Dialog open onOpenChange={(o) => {if(!o&&!busy)setCancelOpen(false);}}>
            <DialogContent className="rd15-editor max-w-md rounded-2xl bg-background" showCloseButton={!busy}>
              <DialogHeader>
                <DialogTitle className="text-lg text-forest">Cancel order {order.orderNo}?</DialogTitle>
              </DialogHeader>
              <Label htmlFor="adm-cancel" className="text-sm text-muted-foreground">
                Reason (stored on the order + audit log)
              </Label>
              <Textarea
                id="adm-cancel" maxLength={300}
                className="bg-card"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. stock issue, buyer request…"
              />
              {saveError&&<p role="alert" className="text-sm text-destructive">{saveError}</p>}
              <p className="text-xs text-muted-foreground">Reserved stock will be released. This action does not issue a payment refund.</p>
              <Button
                className="bg-destructive text-white"
                disabled={busy || cancelReason.trim().length < 3}
                onClick={() => void patch({ action: "cancel", cancelReason }, "Order cancelled")}
              >
                Yes, cancel & release stock
              </Button>
            </DialogContent>
          </Dialog>
        )}
      </DialogContent>
    </Dialog>
  );
}
