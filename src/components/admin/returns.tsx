"use client";

// Returns & refunds management (Section 2): approve/reject/pickup/complete
// return requests (auto-creating refund rows) and process refunds to
// completed with bank reference. Finance-gated via the API.
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { StatusChip, Toolbar, Pager, EmptyRow, Loading, api, rupees, fmtDate } from "./shared";

type ReturnRow = {
  id: string;
  returnNo: string;
  type: string;
  reason: string;
  comment: string | null;
  status: string;
  refundable: number;
  replacementShipment?: string|null;
  adminNote: string | null;
  createdAt: string;
  processedAt: string | null;
  photos: string[];
  items: { name: string; packLabel: string; qty: number }[];
  order: { orderNo: string; total: number; customerName: string; city: string };
  user: { name: string; email: string; phone: string } | null;
  refunds: { id: string; refundNo: string; amount: number; status: string; reference: string | null }[];
};

type RefundRow = {
  id: string;
  refundNo: string;
  amount: number;
  status: string;
  method: string | null;
  gateway: string | null;
  gatewayRefundId: string | null;
  reference: string | null;
  note: string | null;
  createdAt: string;
  processedAt: string | null;
  order: { orderNo: string; customerName: string; paymentMethod: string };
  returnReq: { returnNo: string; type: string } | null;
};

export function ReturnsTab({canManage=true,initialStatus="all"}:{canManage?:boolean;initialStatus?:string}={}) {
  const [rows, setRows] = React.useState<ReturnRow[]>([]);
  const [total, setTotal] = React.useState(0);
  const [status, setStatus] = React.useState(initialStatus);
  const [q, setQ] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [open, setOpen] = React.useState<ReturnRow | null>(null);
  const [note, setNote] = React.useState("");
  const [replacementCourier,setReplacementCourier]=React.useState("");
  const [replacementTracking,setReplacementTracking]=React.useState("");
  const [busy, setBusy] = React.useState(false);
  const pageSize = 20;
  const [error,setError]=React.useState(false),[saveError,setSaveError]=React.useState("");const sequence=React.useRef(0);

  const load = React.useCallback(async () => {
    const seq=++sequence.current;setLoading(true);setError(false);
    try{const { ok,data } = await api<{ requests: ReturnRow[]; total: number }>(
      `/api/admin/returns?q=${encodeURIComponent(q)}&status=${status}&page=${page}&pageSize=${pageSize}`
    );
    if(seq!==sequence.current)return;if(!ok)throw Error();setRows(data.requests??[]);setTotal(data.total??0);
    }catch{if(seq===sequence.current)setError(true);}finally{if(seq===sequence.current)setLoading(false);}
  }, [status, q, page]);

  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), q ? 300 : 0);
    return () => {window.clearTimeout(t);sequence.current++;};
  }, [load, q]);

  const act = async (r: ReturnRow, next: string, extra?: Record<string, unknown>) => {
    if(!canManage||busy)return;
    if (
      ["approved", "rejected", "completed"].includes(next) &&
      !window.confirm(`Mark ${r.returnNo} as ${next}?${r.type==="return"&&(next === "approved" || next === "completed") ? " Refund review follows accepted return completion." : ""}`)
    )
      return;
    setBusy(true);setSaveError("");
    try{const { ok, data } = await api<{ error?: string; refund?: unknown }>(`/api/admin/returns?id=${r.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: next, expectedStatus:r.status,adminNote: note || undefined, ...extra }),
    });
    if (ok) {
      toast.success(`${r.returnNo} → ${next}`);
      setOpen(null);
      setNote("");
      void load();
    } else setSaveError(data.error??"Return update failed");
    }catch{setSaveError("Connection interrupted. Close and reopen the request to verify its current state before retrying.");}finally{setBusy(false);}
  };

  return (
    <div className="space-y-3">
      <Toolbar
        q={q}
        setQ={v=>{setQ(v);setPage(1);}}
        placeholder="Search return no, order, customer…"
        statuses={["requested", "approved", "rejected", "picked_up", "replacement_shipped", "completed", "cancelled"]}
        status={status}
        setStatus={v=>{setStatus(v);setPage(1);}}
      />
      {error?<div role="alert" className="rounded border p-4">Return register unavailable. <Button variant="outline" onClick={()=>void load()}>Retry</Button></div>:loading ? (
        <Loading />
      ) : (
        <>
          <div className="rd15-register min-w-0 overflow-x-auto rounded-xl border border-border/70 bg-card shadow-sm" tabIndex={0} role="region" aria-label="Returns register">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2.5">Request</th>
                  <th className="px-4 py-2.5">Order</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Type / reason</th>
                  <th className="px-4 py-2.5 text-right">Refund est.</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Raised</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <EmptyRow colSpan={7} text="No return requests match." />
                ) : (
                  rows.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => {
                        setSaveError("");setOpen(r);
                        setNote(r.adminNote ?? "");setReplacementCourier("");setReplacementTracking("");
                      }}
                      className="cursor-pointer border-b border-border/40 last:border-0 hover:bg-secondary/30"
                    >
                      <td className="px-4 py-2.5 font-semibold text-forest"><button className="underline" onClick={e=>{e.stopPropagation();setSaveError("");setOpen(r);setNote(r.adminNote??"");setReplacementCourier("");setReplacementTracking("");}}>{r.returnNo}</button></td>
                      <td className="px-4 py-2.5 text-forest/85">{r.order.orderNo}</td>
                      <td className="px-4 py-2.5 text-forest/85">{r.order.customerName}</td>
                      <td className="px-4 py-2.5 text-xs text-forest/75">
                        {r.type} · {r.reason}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-forest">
                        {r.refundable ? rupees(r.refundable) : "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusChip status={r.status} />
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">{fmtDate(r.createdAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={pageSize} total={total} onPage={setPage} />
        </>
      )}

      {open && (
        <Dialog open onOpenChange={(o) => {if(!o&&!busy)setOpen(null);}}>
          <DialogContent className="rd15-editor max-h-[92vh] max-w-lg overflow-y-auto rounded-2xl bg-background" showCloseButton={!busy}>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 font-display text-xl text-forest">
                {open.returnNo} <StatusChip status={open.status} />
              </DialogTitle>
            </DialogHeader>
            {saveError&&<p role="alert" className="rounded border p-3 text-destructive">{saveError}</p>}
            <div className="space-y-3 text-sm">
              <div className="rounded-xl border border-border/70 bg-secondary/30 p-3 text-forest/85">
                <p>
                  <strong>{open.type === "return" ? "Return for refund" : "Replacement"}</strong> · order{" "}
                  {open.order.orderNo} ({rupees(open.order.total)})
                </p>
                <p className="mt-1">{open.reason}</p>
                {open.comment && <p className="mt-1 text-muted-foreground">“{open.comment}”</p>}
                <p className="mt-1 text-xs text-muted-foreground">
                  {open.user ? `${open.user.name} · ${open.user.email} · ${open.user.phone}` : open.order.customerName}
                </p>
              </div>
              <div>
                <p className="font-semibold text-forest">Items</p>
                <ul className="mt-1 space-y-0.5 text-forest/85">
                  {open.items.map((i, idx) => (
                    <li key={idx}>
                      {i.name} ({i.packLabel}) × {i.qty}
                    </li>
                  ))}
                </ul>
              </div>
              {open.photos.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {open.photos.map((p) => (
                    <img key={p} src={p} alt="Return evidence" className="h-20 w-20 rounded-lg object-cover" />
                  ))}
                </div>
              )}
              {open.refunds.length > 0 && (
                <div className="rounded-xl border border-border/70 bg-secondary/30 p-3">
                  <p className="font-semibold text-forest">Refunds</p>
                  {open.refunds.map((f) => (
                    <p key={f.id} className="mt-0.5 text-forest/85">
                      {f.refundNo} · {rupees(f.amount)} · <StatusChip status={f.status} />
                      {f.reference && <span className="ml-1 text-xs text-muted-foreground">ref {f.reference}</span>}
                    </p>
                  ))}
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Process refunds to completion in the Refunds module (Finance role).
                  </p>
                </div>
              )}
              <div>
                <Label htmlFor="ret-note" className="text-xs text-muted-foreground">
                  Note to the buyer (sent as a notification)
                </Label>
                <Input id="ret-note" maxLength={500} readOnly={!canManage} className="mt-1 bg-card" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. pickup scheduled tomorrow" />
              </div>
              <div className="flex flex-wrap gap-2">
                {canManage && open.status === "requested" && (
                  <>
                    <Button size="sm" className="rounded-full bg-leaf-dark text-cream" disabled={busy} onClick={() => void act(open, "approved")}>
                      Approve
                    </Button>
                    <Button size="sm" variant="outline" className="rounded-full border-destructive/30 text-destructive" disabled={busy} onClick={() => void act(open, "rejected")}>
                      Reject
                    </Button>
                  </>
                )}
                {canManage && open.status === "approved" && (
                  <>
                    <Button size="sm" className="rounded-full bg-leaf-dark text-cream" disabled={busy} onClick={() => void act(open, "picked_up")}>
                      Mark picked up
                    </Button>
                    <Button size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={() => void act(open, "cancelled")}>Cancel request</Button>
                  </>
                )}
                {canManage&&open.status==="picked_up"&&open.type==="return"&&<Button disabled={busy} onClick={()=>void act(open,"completed")}>Accept return & create refund</Button>}
                {canManage&&open.status==="picked_up"&&open.type==="replacement"&&<div className="w-full space-y-2"><Label htmlFor="rep-courier">Replacement courier</Label><Input id="rep-courier" maxLength={60} value={replacementCourier} onChange={e=>setReplacementCourier(e.target.value)}/><Label htmlFor="rep-awb">Replacement tracking number</Label><Input id="rep-awb" maxLength={40} value={replacementTracking} onChange={e=>setReplacementTracking(e.target.value)}/><Button disabled={busy||replacementCourier.trim().length<2||!/^[A-Za-z0-9][A-Za-z0-9-]{2,39}$/.test(replacementTracking.trim())} onClick={()=>void act(open,"replacement_shipped",{courier:replacementCourier,trackingNumber:replacementTracking})}>Allocate stock & record dispatch</Button></div>}
                {open.replacementShipment&&<p className="w-full text-xs">Replacement: {JSON.parse(open.replacementShipment).courier} · {JSON.parse(open.replacementShipment).trackingNumber}</p>}
                {canManage&&open.status==="replacement_shipped"&&<Button disabled={busy} onClick={()=>void act(open,"completed")}>Confirm replacement delivered</Button>}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/** The refund's payment went through Razorpay (order-level method signal). */
const viaGateway = (r: RefundRow) =>
  r.order.paymentMethod === "razorpay" || r.gateway === "razorpay";

/** A gateway refund has been executed or referenced (rfnd_… id present). */
const gatewayLinked = (r: RefundRow) =>
  r.gateway != null ||
  (r.gatewayRefundId ?? "").startsWith("rfnd_") ||
  (r.reference ?? "").startsWith("rfnd_");

export function RefundsTab({canManage=true,initialStatus="all"}:{canManage?:boolean;initialStatus?:string}={}) {
  const [rows, setRows] = React.useState<RefundRow[]>([]);
  const [total, setTotal] = React.useState(0);
  const [status, setStatus] = React.useState(initialStatus);
  const [page, setPage] = React.useState(1);
  const [q,setQ]=React.useState("");
  const [loadError,setLoadError]=React.useState(false),[saveError,setSaveError]=React.useState("");
  const sequence=React.useRef(0);
  const [loading, setLoading] = React.useState(true);
  const [open, setOpen] = React.useState<RefundRow | null>(null);
  const [reference, setReference] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const pageSize = 20;

  const load = React.useCallback(async () => {
    const seq=++sequence.current;setLoading(true);setLoadError(false);
    try {
      const {ok,data}=await api<{refunds:RefundRow[];total:number}>(`/api/admin/refunds?q=${encodeURIComponent(q)}&status=${status}&page=${page}&pageSize=${pageSize}`);
      if(seq!==sequence.current)return;
      if(!ok)throw Error("Refund register unavailable");
      setRows(data.refunds??[]);setTotal(data.total??0);
    }catch{if(seq===sequence.current)setLoadError(true);}
    finally{if(seq===sequence.current)setLoading(false);}
  }, [status, page,q]);

  React.useEffect(() => {
    const timer=window.setTimeout(()=>void load(),q?250:0);
    return()=>{window.clearTimeout(timer);sequence.current++;};
  }, [load,q]);

  const setRefundStatus = async (r: RefundRow, next: string) => {
    if(busy||!canManage)return;
    setBusy(true);setSaveError("");
    try{
    const { ok, data } = await api<{ error?: string }>(`/api/admin/refunds?id=${r.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: next, reference: reference || undefined }),
    });
    if (ok) {
      toast.success(`${r.refundNo} → ${next}`);
      setOpen(null);
      setReference("");
      void load();
    } else {setSaveError(data.error??"Refund update failed");void load();}
    }catch{setSaveError("Connection interrupted. Refresh the register and verify refund status before retrying.");void load();}
    finally{setBusy(false);}
  };

  return (
    <div className="space-y-3">
      <Toolbar
        q={q}
        setQ={v=>{setQ(v);setPage(1);}}
        placeholder="Search refund, order or customer…"
        statuses={["open_queue","pending", "approved", "processing", "completed", "failed"]}
        status={status}
        setStatus={v=>{setStatus(v);setPage(1);}}
      />
      {loading ? (
        <Loading />
      ) : loadError ? (
        <div role="alert" className="rounded-lg border p-4">Refund register unavailable. <Button variant="outline" onClick={()=>void load()}>Retry</Button></div>
      ) : (
        <>
          <div className="rd15-register min-w-0 overflow-x-auto rounded-xl border border-border/70 bg-card shadow-sm" tabIndex={0} role="region" aria-label="Refunds register">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2.5">Refund</th>
                  <th className="px-4 py-2.5">Order</th>
                  <th className="px-4 py-2.5">Source</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Gateway refund</th>
                  <th className="px-4 py-2.5">Reference</th>
                  <th className="px-4 py-2.5">Created</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <EmptyRow colSpan={8} text="No refunds match." />
                ) : (
                  rows.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => {
                        setOpen(r);
                        setReference(r.reference ?? "");setSaveError("");
                      }}
                      className="cursor-pointer border-b border-border/40 last:border-0 hover:bg-secondary/30"
                    >
                      <td className="px-4 py-2.5 font-semibold text-forest">{r.refundNo}</td>
                      <td className="px-4 py-2.5 text-forest/85">{r.order.orderNo}</td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">
                        {r.returnReq ? `${r.returnReq.returnNo} (${r.returnReq.type})` : r.order.paymentMethod}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-forest">
                        {rupees(r.amount)}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusChip status={r.status} />
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-mono text-xs text-forest/80">{r.gatewayRefundId ?? "—"}</p>
                        <p className="text-[0.65rem] uppercase tracking-wide text-muted-foreground">
                          {r.gateway ?? "—"}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{r.reference ?? "—"}</td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">{fmtDate(r.createdAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={pageSize} total={total} onPage={setPage} />
        </>
      )}

      {open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(null)}>
          <DialogContent className="rd15-editor max-w-md rounded-2xl bg-background">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 font-display text-lg text-forest">
                {open.refundNo} <StatusChip status={open.status} />
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-3 text-sm text-forest/85">
              <p>
                {rupees(open.amount)} to {open.order.customerName} · order {open.order.orderNo} ·{" "}
                {open.method ?? "original payment method"}
              </p>
              {(viaGateway(open) || gatewayLinked(open)) && (
                <p className="rounded-xl border border-sky-teal/30 bg-sky-teal/10 px-3 py-2 text-xs text-forest">
                  Razorpay payment — marking processing executes the gateway refund; the rfnd_…
                  reference is recorded automatically when the gateway responds.
                </p>
              )}
              <div>
                <Label htmlFor="ref-utr" className="text-xs text-muted-foreground">
                  Bank / gateway reference (UTR, refund id…)
                </Label>
                <Input id="ref-utr" readOnly={!canManage||viaGateway(open)||["completed","failed"].includes(open.status)} className="mt-1 bg-card" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UTR…" />
                <p className="mt-0.5 text-[0.65rem] text-muted-foreground">
                  {viaGateway(open)
                    ? "Optional here — the gateway reference is filled in automatically."
                    : "Required to complete a manual (COD / bank transfer) refund."}
                </p>
              </div>
              {saveError&&<p role="alert" className="text-sm text-destructive">{saveError}</p>}
              {canManage && !["completed","failed"].includes(open.status) && (
                <div className="flex flex-wrap gap-2">
                  {open.status === "pending" && (
                    <Button size="sm" className="rounded-full bg-leaf-dark text-cream" disabled={busy} onClick={() => void setRefundStatus(open, "approved")}>
                      Approve
                    </Button>
                  )}
                  {open.status==="approved"&&<Button size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={() => void setRefundStatus(open, "processing")}>
                    {viaGateway(open) ? "Execute gateway refund" : "Mark processing"}
                  </Button>}
                  {open.status==="processing"&&!viaGateway(open)&&<Button
                    size="sm"
                    className="rounded-full bg-leaf-dark text-cream"
                    disabled={busy || reference.trim().length < 4}
                    onClick={() =>
                      void (async () => {
                        if (!window.confirm(`Complete refund ${open.refundNo} of ${rupees(open.amount)}? The buyer gets a notification.`))
                          return;
                        await setRefundStatus(open, "completed");
                      })()
                    }
                  >
                    Complete refund
                  </Button>}
                  {["pending","approved"].includes(open.status)&&<Button size="sm" variant="outline" className="rounded-full border-destructive/30 text-destructive" disabled={busy} onClick={() => void setRefundStatus(open, "failed")}>
                    Mark failed
                  </Button>}
                </div>
              )}
              {open.status==="processing"&&viaGateway(open)&&<p role="status" className="rounded-lg border p-2">Await verified provider confirmation. Do not issue another refund.</p>}
              {open.note&&<p className="text-xs text-muted-foreground">{open.note}</p>}
              {open.status === "completed" && (
                <p className="rounded-lg bg-leaf/10 px-3 py-2 text-xs text-leaf-dark">
                  Completed {open.processedAt ? fmtDate(open.processedAt) : ""} — the recorded payment status reflects total completed refunds.
                </p>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
