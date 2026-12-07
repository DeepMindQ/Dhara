"use client";

// Customers (Section 2): searchable profiles with real purchase aggregates,
// block / unblock with audit trail.
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Toolbar, Pager, EmptyRow, Loading, api, rupees, fmtDay } from "./shared";
import {Dialog,DialogContent,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import {StatusChip} from "./shared";
import { Ban, ShieldCheck } from "lucide-react";

type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  isVerified: boolean;
  deleteRequestAt: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  sessionEpoch:number;
  orders: number;
  orderValue:number;
  netCollected:number;
  segment:string;
  marketingOptIn?:boolean;
  lastOrder: string | null;
};

type Detail={customer:Customer;metrics:{orders:number;orderValue:number;captured:number;refunded:number;netCollected:number;segment:string};orders:{id:string;orderNo:string;total:number;status:string;createdAt:string;source:string}[];tickets:{ticketNo:string;subject:string;status:string;priority:string}[];returns:{returnNo:string;type:string;status:string;order:{orderNo:string}}[]};
export function CustomersTab({canManage=false,onOrder}:{canManage?:boolean;onOrder?:(orderNo:string)=>void}={}) {
  const [rows, setRows] = React.useState<Customer[]>([]);
  const [total, setTotal] = React.useState(0);
  const [q, setQ] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const pageSize = 20;
  const [error,setError]=React.useState(false),[detailId,setDetailId]=React.useState<string|null>(null),[detail,setDetail]=React.useState<Detail|null>(null),[detailError,setDetailError]=React.useState(false);
  const sequence=React.useRef(0),[detailRetry,setDetailRetry]=React.useState(0),[busy,setBusy]=React.useState<string|null>(null),[actionError,setActionError]=React.useState("");
  React.useEffect(()=>{if(!detailId)return;setDetailError(false);let alive=true;void api<Detail>("/api/admin/customers/"+detailId).then(({ok,data})=>{if(alive){if(ok)setDetail(data);else setDetailError(true);}}).catch(()=>{if(alive)setDetailError(true);});return()=>{alive=false;};},[detailId,detailRetry]);

  const load = React.useCallback(async () => {
    const seq=++sequence.current;setLoading(true);setError(false);
    try{const {ok,data}=await api<{customers:Customer[];total:number}>(`/api/admin/customers?q=${encodeURIComponent(q)}&status=${status}&page=${page}&pageSize=${pageSize}`);if(seq!==sequence.current)return;if(!ok)throw Error();setRows(data.customers??[]);setTotal(data.total??0);setError(false);}catch{if(seq===sequence.current)setError(true);}finally{if(seq===sequence.current)setLoading(false);}
  }, [q, status, page]);

  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), q ? 300 : 0);
    return () => {window.clearTimeout(t);sequence.current++;};
  }, [load, q]);

  const toggle = async (c: Customer) => {
    if(!canManage||busy)return;
    const verb = c.isActive ? "block" : "unblock";
    if (!window.confirm(`${verb === "block" ? "Block" : "Unblock"} ${c.name}?`)) return;
    setBusy(c.id);setActionError("");try{const { ok, data } = await api<{ error?: string }>("/api/admin/customers", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: c.id, isActive: !c.isActive,expectedSessionEpoch:c.sessionEpoch }),
    });
    if (ok) {
      toast.success(`${c.name} ${verb === "block" ? "blocked — sessions die on next request" : "unblocked"}`);
      await load();
    } else {setActionError(data.error??"Customer update failed");await load();}
    }catch{setActionError("Connection interrupted. Refresh and verify the account state before retrying.");}finally{setBusy(null);}
  };

  return (
    <div className="space-y-3">
      <Toolbar
        q={q}
        setQ={v=>{setQ(v);setPage(1);}}
        placeholder="Search name, email, phone…"
        statuses={["active", "blocked"]}
        status={status}
        setStatus={v=>{setStatus(v);setPage(1);}}
      />
      {actionError&&<p role="alert" className="rounded border p-3 text-destructive">{actionError} <Button variant="outline" onClick={()=>void load()}>Refresh customers</Button></p>}
      {error?<p className="rounded-xl border p-4">Customer directory unavailable. <Button variant="outline" onClick={()=>void load()}>Retry</Button></p>:loading ? (
        <Loading />
      ) : (
        <>
          <div className="rd15-register min-w-0 overflow-x-auto rounded-xl border border-border/70 bg-card shadow-sm">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Contact</th>
                  <th className="px-4 py-2.5 text-right">Orders</th>
                  <th className="px-4 py-2.5 text-right">Net collected</th>
                  <th className="px-4 py-2.5">Joined</th>
                  <th className="px-4 py-2.5">State</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <EmptyRow colSpan={7} text="No customers match." />
                ) : (
                  rows.map((c) => (
                    <tr key={c.id} className="border-b border-border/40 last:border-0">
                      <td className="px-4 py-2.5">
                        <button className="font-semibold text-forest underline" onClick={()=>{setDetail(null);setDetailError(false);setDetailId(c.id);}}>{c.name}</button><p className="text-xs text-muted-foreground">{c.segment}</p>
                        {c.deleteRequestAt && (
                          <p className="text-xs font-bold text-destructive">deletion requested</p>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-forest/80">
                        {c.email}
                        <br />
                        {c.phone ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-forest/85">{c.orders}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-forest">
                        {rupees(c.netCollected)}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">{fmtDay(c.createdAt)}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            c.isActive ? "bg-leaf/15 text-leaf-dark" : "bg-destructive/10 text-destructive"
                          }`}
                        >
                          {c.isActive ? (c.isVerified ? "active" : "unverified") : "blocked"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {canManage&&<Button
                          size="sm"
                          variant="outline"
                          className={`h-7 rounded-full ${c.isActive ? "border-destructive/30 text-destructive" : "border-leaf/40 text-leaf-dark"}`}
                          disabled={!!busy} onClick={() => void toggle(c)}
                        >
                          {c.isActive ? (
                            <>
                              <Ban className="mr-1 h-3 w-3" aria-hidden />
                              Block
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="mr-1 h-3 w-3" aria-hidden />
                              Unblock
                            </>
                          )}
                        </Button>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={pageSize} total={total} onPage={setPage} />
        </>
      )}
      <Dialog open={!!detailId} onOpenChange={v=>{if(!v)setDetailId(null);}}><DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto"><DialogHeader><DialogTitle>Customer 360</DialogTitle></DialogHeader>{detailError?<p role="alert">Customer history unavailable. <Button variant="outline" onClick={()=>setDetailRetry(n=>n+1)}>Retry history</Button></p>:!detail?<Loading/>:<div className="space-y-4"><div><h3 className="break-words text-xl font-semibold">{detail.customer.name}</h3><p className="text-sm">{detail.customer.email} · {detail.customer.phone??"No phone"}</p><p className="text-xs text-muted-foreground">{detail.metrics.segment} · {detail.customer.marketingOptIn&&!detail.customer.deleteRequestAt?"Marketing consent recorded":"No active marketing consent"}</p></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Confirmed orders",detail.metrics.orders],["Order value",rupees(detail.metrics.orderValue)],["Refunded",rupees(detail.metrics.refunded)],["Net collected",rupees(detail.metrics.netCollected)]].map(([k,v])=><div key={k} className="rounded-lg border p-3"><p className="text-xs">{k}</p><p className="text-lg font-semibold">{v}</p></div>)}</div><h3 className="font-semibold">Latest 100 orders</h3>{detail.orders.map(o=><div key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm"><button className="underline" onClick={()=>{setDetailId(null);onOrder?.(o.orderNo);}}>{o.orderNo}</button><span>{fmtDay(o.createdAt)} · {o.source}</span><StatusChip status={o.status}/><strong>{rupees(o.total)}</strong></div>)}{!detail.orders.length&&<p>No orders.</p>}<h3 className="font-semibold">Latest support cases</h3>{detail.tickets.map(t=><div key={t.ticketNo} className="border-b py-2 text-sm">{t.ticketNo} · {t.subject} <StatusChip status={t.status}/></div>)}{!detail.tickets.length&&<p>No support cases.</p>}<h3 className="font-semibold">Latest returns & replacements</h3>{detail.returns.map(r=><div key={r.returnNo} className="border-b py-2 text-sm">{r.returnNo} · {r.order.orderNo} · {r.type} <StatusChip status={r.status}/></div>)}{!detail.returns.length&&<p>No returns.</p>}</div>}</DialogContent></Dialog>
    </div>
  );
}
