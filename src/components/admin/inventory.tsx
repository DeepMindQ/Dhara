"use client";

// Inventory — batch (lot) management: stock lives in ProductBatch rows,
// never in the product packs JSON. Create batches, adjust quantities,
// quarantine and recall with blast-radius lookup (orders that received
// units of a batch). Allocation is FEFO — the table mirrors the server
// order (status, then earliest best-before first).
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Plus,
  Minus,
  RefreshCw,
  AlertTriangle,
  ShieldOff,
  ShieldCheck,
  ListTree,
} from "lucide-react";
import { Toolbar, EmptyRow, Loading, api, fmtDay, rupees, StatusChip, useConfirm, Pager } from "./shared";

type BatchRow = {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  packId: string;
  packLabel: string;
  sku: string;
  batchCode: string;
  mfgDate: string | null;
  bestBefore: string | null;
  qty: number;
  sellableQty:number;
  eligibilityReason:string|null;
  status: "active" | "recalled" | "quarantined" | "depleted";
  note: string | null;
  createdAt: string;
};

type ProductOption = {
  id: string;
  name: string;
  slug: string;
  packs: { id: string; label: string; sku?: string }[];
};

type AffectedLine = {
  qty: number;
  lineTotal: number;
  order: {
    id: string;
    orderNo: string;
    status: string;
    createdAt: string;
    userId: string | null;
    customerName: string;
    phone: string;
    email: string | null;
  };
};

const BATCH_TINTS: Record<string, string> = {
  active: "bg-leaf/15 text-leaf-dark border-leaf/40",
  recalled: "bg-destructive/10 text-destructive border-destructive/30",
  quarantined: "bg-gold/15 text-gold-dark border-gold/40",
  depleted: "bg-secondary/70 text-muted-foreground border-border",
};

function BatchChip({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${
        BATCH_TINTS[status] ?? "bg-espresso/10 text-forest border-espresso/30"
      }`}
    >
      {status}
    </span>
  );
}

/** Best-before dates within 60 days (or already past) get a red highlight. */
const nearExpiry = (s: string | null) => {
  if (!s) return false;
  return new Date(s).getTime() - Date.now() < 60 * 86400 * 1000;
};

export function InventoryTab({canManage=true}:{canManage?:boolean}={}) {
  const [all, setAll] = React.useState<BatchRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [q, setQ] = React.useState("");
  const [page,setPage]=React.useState(1),[total,setTotal]=React.useState(0),[status,setStatus]=React.useState("all"),[error,setError]=React.useState(false),[shelfDays,setShelfDays]=React.useState(0);
  const pageSize=50,sequence=React.useRef(0);
  const [creating, setCreating] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [delta, setDelta] = React.useState<Record<string, string>>({});
  const [adjustment,setAdjustment]=React.useState<{batch:BatchRow;amount:number}|null>(null);
  const [adjustReason,setAdjustReason]=React.useState("count_correction");
  const [adjustNote,setAdjustNote]=React.useState("");
  const [mutationError,setMutationError]=React.useState("");
  const [affectedError,setAffectedError]=React.useState("");
  const [recallOpen, setRecallOpen] = React.useState<BatchRow | null>(null);
  const [recallNote, setRecallNote] = React.useState("");
  const [recallBusy, setRecallBusy] = React.useState(false);
  const [expanded, setExpanded] = React.useState<string | null>(null);
  const [affected, setAffected] = React.useState<Record<string, AffectedLine[]>>({});
  const [affectedBusy, setAffectedBusy] = React.useState<string | null>(null);
  const confirm = useConfirm();

  const load = React.useCallback(async () => {
    const seq=++sequence.current;setLoading(true);setError(false);
    try{const {ok,data}=await api<{batches:BatchRow[];total:number;minShelfLifeDays:number}>(`/api/admin/batches?page=${page}&pageSize=${pageSize}&q=${encodeURIComponent(q)}&status=${status}`);if(seq!==sequence.current)return;if(!ok||!Array.isArray(data.batches))throw Error();setAll(data.batches);setTotal(data.total);setShelfDays(data.minShelfLifeDays);}catch{if(seq===sequence.current)setError(true);}finally{if(seq===sequence.current)setLoading(false);}
  }, [page,q,status]);

  React.useEffect(() => {
    const t=window.setTimeout(()=>void load(),q?250:0);
    return()=>{window.clearTimeout(t);sequence.current++;};
  }, [load,q]);

  // Expanding a row lazily fetches its recall blast radius (PUT /api/admin/batches).
  React.useEffect(() => {
    if (!expanded || affected[expanded]) return;
    let cancelled = false;
    setAffectedBusy(expanded);setAffectedError("");
    void (async () => {
      try{const { ok,data } = await api<{ affected?: AffectedLine[] }>("/api/admin/batches", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ batchId: expanded }),
      });
      if (cancelled) return;
      if(!ok||!Array.isArray(data.affected))throw Error("Affected orders could not be loaded. Close and reopen this row to retry.");
      setAffected((m) => ({ ...m, [expanded]: data.affected! }));
      }catch(e){if(!cancelled)setAffectedError((e as Error).message);}finally{if(!cancelled)setAffectedBusy(null);}
    })();
    return () => {
      cancelled = true;
    };
  }, [expanded,affected]);

  const rows=all;

  const rowDelta = (b: BatchRow) => Number(delta[b.id] ?? "1");

  const adjust = (b:BatchRow,amount:number)=>{setMutationError("");setAdjustReason("count_correction");setAdjustNote("");setAdjustment({batch:b,amount});};
  const saveAdjustment = async()=>{
    if(!adjustment||busyId)return;
    const {batch:b,amount}=adjustment;
    setMutationError("");
    if(!Number.isSafeInteger(amount)||!amount||Math.abs(amount)>100000||b.qty+amount<0||b.qty+amount>100000){setMutationError("Enter a whole-number adjustment resulting in 0–100,000 units.");return;}
    if(amount>0&&adjustReason!=="count_correction"){setMutationError("Increasing stock requires a physical stock correction.");return;}
    if(adjustNote.trim().length<3){setMutationError("Enter the physical count or damage evidence.");return;}
    setBusyId(b.id);
    try{
    const { ok, data } = await api<{ error?: string; batch?: { qty: number } }>("/api/admin/batches", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ batchId: b.id, action: "adjust", delta: amount,reason:adjustReason,note:adjustNote.trim(),expectedQty:b.qty,expectedStatus:b.status }),
    });
    if (ok) {
      toast.success(`${b.batchCode}: ${amount > 0 ? "+" : ""}${amount} → ${data.batch?.qty ?? "?"} units`);
      setAdjustment(null);void load();
    } else setMutationError(data.error ?? "Adjustment failed");
    }catch{setMutationError("Connection interrupted. Close and refresh stock before retrying to prevent duplicate adjustments.");}finally{setBusyId(null);}
  };

  const toggleAffected = (b: BatchRow) => {
    setAffectedError("");setExpanded((cur) => (cur === b.id ? null : b.id));
  };

  const act = async (b: BatchRow, action: "quarantine" | "reactivate") => {
    if(busyId)return;setMutationError("");setBusyId(b.id);
    try{const { ok, data } = await api<{ error?: string }>("/api/admin/batches", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ batchId: b.id, action }),
    });
    if (ok) {
      toast.success(`${b.batchCode} → ${action === "quarantine" ? "quarantined" : "active"}`);
      void load();
    } else setMutationError(data.error ?? "Failed");
    }catch{setMutationError("Connection interrupted. Refresh the batch register before retrying.");}finally{setBusyId(null);}
  };

  const doRecall = async () => {
    if (!recallOpen||recallBusy) return;
    setMutationError("");setRecallBusy(true);
    try{const { ok, data } = await api<{ error?: string; affectedOrders?: number }>("/api/admin/batches", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        batchId: recallOpen.id,
        action: "recall",
        note: recallNote.trim() || undefined,
      }),
    });
    if (ok) {
      toast.success(`Recalled — ${data.affectedOrders ?? 0} orders affected`);
      setAffected(m=>{const next={...m};delete next[recallOpen.id];return next;});
      setExpanded(recallOpen.id);
      setRecallOpen(null);
      setRecallNote("");
      void load();
    } else setMutationError(data.error ?? "Recall failed");
    }catch{setMutationError("Connection interrupted. Refresh the batch register before retrying.");}finally{setRecallBusy(false);}
  };

  return (
    <div className="space-y-3">
      <Toolbar
        q={q}
        setQ={v=>{setQ(v);setPage(1);}}
        placeholder="Search product, batch code, SKU…"
        extra={
          <>
            <Button size="sm" variant="outline" className="rounded-full" onClick={() => void load()}>
              <RefreshCw className="mr-1 h-3.5 w-3.5" aria-hidden />
              Refresh
            </Button>
            {canManage&&<Button size="sm" className="rounded-full bg-leaf-dark text-cream" onClick={() => setCreating(true)}>
              <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />
              New batch
            </Button>}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-3"><label className="text-sm">Batch status <select aria-label="Batch status" className="rounded border bg-card p-2" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}>{["all","active","depleted","quarantined","recalled"].map(s=><option key={s}>{s}</option>)}</select></label><p className="text-xs text-muted-foreground">Minimum remaining shelf life: {shelfDays} days</p></div>
      {!loading&&!error&&<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Matching batches",total],["Physical units on this page",rows.reduce((n,b)=>n+b.qty,0)],["Sellable units on this page",rows.reduce((n,b)=>n+b.sellableQty,0)],["Blocked units on this page",rows.reduce((n,b)=>n+b.qty-b.sellableQty,0)]].map(([label,value])=><div key={label} className="rd15-kpi rounded-lg border bg-card p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-semibold tabular-nums">{value}</p></div>)}</div>}
      <p className="text-xs text-muted-foreground">
        Stock is tracked per batch (lot). Checkout allocates first-expiry-first-out and never sells
        quarantined, recalled or near-expiry batches — only active ones with shelf life left.
      </p>

      {mutationError&&!adjustment&&!recallOpen&&<p role="alert" className="rounded border p-3 text-sm text-destructive">{mutationError}</p>}
      {error?<div role="alert" className="rounded border p-4">Batch register unavailable. <Button variant="outline" onClick={()=>void load()}>Retry</Button></div>:loading ? (
        <Loading />
      ) : (
        <div className="rd15-register min-w-0 overflow-x-auto rounded-xl border border-border/70 bg-card shadow-sm">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5">SKU</th>
                <th className="px-4 py-2.5">Pack</th>
                <th className="px-4 py-2.5">Batch code</th>
                <th className="px-4 py-2.5">Mfg</th>
                <th className="px-4 py-2.5">Best before</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <EmptyRow colSpan={9} text="No batches yet — create one to bring stock online." />
              ) : (
                rows.map((b) => (
                  <React.Fragment key={b.id}>
                    <tr className="border-b border-border/40 last:border-0 hover:bg-secondary/30">
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-forest">{b.productName}</p>
                        {b.note && <p className="text-xs text-muted-foreground">{b.note}</p>}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-forest/80">{b.sku}</td>
                      <td className="px-4 py-2.5 text-forest/80">{b.packLabel}</td>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-forest">{b.batchCode}</td>
                      <td className="px-4 py-2.5 text-xs text-forest/80">{b.mfgDate ? fmtDay(b.mfgDate) : "—"}</td>
                      <td className="px-4 py-2.5 text-xs">
                        {b.bestBefore ? (
                          <span
                            className={`${
                              nearExpiry(b.bestBefore)
                                ? "font-semibold text-destructive"
                                : "text-forest/80"
                            }`}
                          >
                            {fmtDay(b.bestBefore)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <span
                          className={`font-bold tabular-nums ${b.qty <= 5 ? "text-destructive" : "text-forest"}`}
                        >
                          {b.qty}
                        </span><p className="text-xs text-muted-foreground">{b.sellableQty} sellable</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <BatchChip status={b.status} />{b.eligibilityReason&&<p className="mt-1 text-xs text-muted-foreground">{b.eligibilityReason}</p>}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          {canManage&&<><Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            aria-label={`Decrease ${b.batchCode} quantity`}
                            disabled={!!busyId}
                            onClick={() => void adjust(b, -rowDelta(b))}
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                          <Input
                            className="h-7 w-12 rounded-lg bg-card text-center text-xs tabular-nums"
                            inputMode="numeric"
                            value={delta[b.id] ?? "1"}
                            onChange={(e) =>
                              setDelta({ ...delta, [b.id]: e.target.value.replace(/[^0-9]/g, "") || "1" })
                            }
                            aria-label="Quantity adjustment step"
                          />
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            aria-label={`Increase ${b.batchCode} quantity`}
                            disabled={!!busyId}
                            onClick={() => void adjust(b, rowDelta(b))}
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                          {b.status === "active" && (
                            <>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 rounded-full px-2 text-destructive hover:text-destructive"
                                disabled={!!busyId}
                                onClick={() => {
                                  setMutationError("");setRecallNote("");
                                  setRecallOpen(b);
                                }}
                              >
                                <AlertTriangle className="mr-1 h-3.5 w-3.5" aria-hidden />
                                Recall
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 rounded-full px-2 text-gold-dark"
                                disabled={!!busyId}
                                onClick={() =>
                                  confirm(
                                    `Quarantine batch ${b.batchCode}? It stops being sold immediately (units stay on the lot).`,
                                    () => void act(b, "quarantine")
                                  )
                                }
                              >
                                <ShieldOff className="mr-1 h-3.5 w-3.5" aria-hidden />
                                Quarantine
                              </Button>
                            </>
                          )}
                          {b.status === "quarantined" && b.qty>0 && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 rounded-full px-2 text-leaf-dark"
                              disabled={!!busyId}
                              onClick={() =>
                                confirm(
                                  `Reactivate batch ${b.batchCode}? It becomes sellable again if shelf life remains.`,
                                  () => void act(b, "reactivate")
                                )
                              }
                            >
                              <ShieldCheck className="mr-1 h-3.5 w-3.5" aria-hidden />
                              Reactivate
                            </Button>
                          )}
                          </>}
                          {(true) && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 rounded-full px-2"
                              onClick={() => toggleAffected(b)}
                              aria-expanded={expanded === b.id}
                            >
                              <ListTree className="mr-1 h-3.5 w-3.5" aria-hidden />
                              {expanded === b.id ? "Hide orders" : "Affected orders"}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {expanded === b.id && (
                      <tr className="border-b border-border/40 bg-secondary/20">
                        <td colSpan={9} className="px-4 py-3">
                          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                            Orders that received batch {b.batchCode}
                          </p>
                          {affectedError?<p role="alert">{affectedError}</p>:affectedBusy === b.id ? (
                            <Loading />
                          ) : (affected[b.id] ?? []).length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                              No orders have been allocated units from this batch.
                            </p>
                          ) : (
                            <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                              {(affected[b.id] ?? []).map((line) => (
                                <div
                                  key={line.order.id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-card px-3 py-2 text-xs"
                                >
                                  <span className="font-semibold text-forest">{line.order.orderNo}</span>
                                  <StatusChip status={line.order.status} />
                                  <span className="text-forest/85">
                                    {line.order.customerName} · {line.order.phone}
                                    {line.order.email ? ` · ${line.order.email}` : ""}
                                  </span>
                                  <span className="tabular-nums text-forest/85">
                                    {line.qty} unit{line.qty === 1 ? "" : "s"} · {rupees(line.lineTotal)}
                                  </span>
                                  <span className="text-muted-foreground">{fmtDay(line.order.createdAt)}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {!loading&&!error&&<Pager page={page} pageSize={pageSize} total={total} onPage={setPage}/>}

      {canManage && creating && (
        <BatchCreateDialog
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            void load();
          }}
        />
      )}

      {canManage&&adjustment&&<Dialog open onOpenChange={o=>{if(!o&&!busyId){setAdjustment(null);setMutationError("");}}}><DialogContent className="rd15-editor max-w-md rounded-xl bg-background" showCloseButton={!busyId}><DialogHeader><DialogTitle>Adjust online stock</DialogTitle></DialogHeader><p className="text-sm">{adjustment.batch.productName} · {adjustment.batch.packLabel} · {adjustment.batch.batchCode}</p><div className="grid grid-cols-2 gap-2 rounded border p-3 text-sm"><div>Current units<strong className="block text-xl">{adjustment.batch.qty}</strong></div><div>After adjustment<strong className="block text-xl">{adjustment.batch.qty+adjustment.amount}</strong></div></div><label className="block text-sm">Quantity change<Input aria-label="Quantity change" type="number" step="1" value={adjustment.amount} disabled={!!busyId} onChange={e=>setAdjustment({...adjustment,amount:Number(e.target.value)})}/></label><label className="block text-sm">Adjustment reason<select aria-label="Adjustment reason" className="mt-1 w-full rounded border bg-card p-2" value={adjustReason} disabled={!!busyId} onChange={e=>setAdjustReason(e.target.value)}><option value="count_correction">Physical stock correction</option>{adjustment.amount<0&&<><option value="damage">Damaged packs</option><option value="write_off">Write-off</option></>}</select></label><label className="block text-sm">Stock count / evidence<Textarea aria-label="Stock count evidence" maxLength={300} value={adjustNote} disabled={!!busyId} onChange={e=>setAdjustNote(e.target.value)}/></label>{mutationError&&<p role="alert" className="text-sm text-destructive">{mutationError}</p>}<div className="flex justify-end gap-2"><Button variant="outline" disabled={!!busyId} onClick={()=>{setAdjustment(null);setMutationError("");}}>Cancel</Button><Button disabled={!!busyId} onClick={()=>void saveAdjustment()}>{busyId?"Saving…":"Save adjustment"}</Button></div></DialogContent></Dialog>}
      {canManage && recallOpen && (
        <Dialog open onOpenChange={(o) => {if(!o&&!recallBusy)setRecallOpen(null);}}>
          <DialogContent className="rd15-editor max-w-md rounded-2xl bg-background">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 font-display text-lg text-forest">
                <AlertTriangle className="h-4 w-4 text-destructive" aria-hidden />
                Recall batch {recallOpen.batchCode}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-3 text-sm">
              <p className="rounded-xl border border-border/70 bg-secondary/30 p-3 text-forest/85">
                {recallOpen.productName} · {recallOpen.packLabel} · {recallOpen.qty} units. Recalling stops
                all sales of this lot immediately. Account notifications are generated for affected registered customers; recall emails are queued for orders with an email address. Delivery is not guaranteed until email processing succeeds.
              </p>
              <div>
                <Label htmlFor="recall-note" className="text-xs text-muted-foreground">
                  Reason / note (kept on the batch)
                </Label>
                <Textarea
                  id="recall-note"
                  className="mt-1 bg-card"
                  rows={3}
                  value={recallNote}
                  onChange={(e) => setRecallNote(e.target.value)}
                  placeholder="e.g. quality deviation detected in this lot"
                />
              </div>
              {mutationError&&<p role="alert" className="text-sm text-destructive">{mutationError}</p>}
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1 rounded-full"
                  disabled={recallBusy}
                  onClick={() => setRecallOpen(null)}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  className="flex-1 rounded-full"
                  disabled={recallBusy||recallNote.trim().length<3}
                  onClick={() => void doRecall()}
                >
                  {recallBusy ? "Recalling…" : "Recall batch"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function BatchCreateDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [products, setProducts] = React.useState<ProductOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError,setLoadError]=React.useState("");
  const [productId, setProductId] = React.useState("");
  const [packId, setPackId] = React.useState("");
  const [batchCode, setBatchCode] = React.useState("");
  const [qty, setQty] = React.useState("0");
  const [mfgDate, setMfgDate] = React.useState("");
  const [bestBefore, setBestBefore] = React.useState("");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [saveError,setSaveError]=React.useState("");

  const loadProducts=React.useCallback(async()=>{setLoading(true);setLoadError("");try{const all:ProductOption[]=[];let page=1,total=0;do{const {ok,data}=await api<{products:ProductOption[];total:number}>(`/api/admin/products?pageSize=100&page=${page}`);if(!ok||!Array.isArray(data.products)||!Number.isFinite(data.total))throw Error("Could not load products");total=data.total;all.push(...data.products);if(!data.products.length)break;page++;}while(all.length<total&&page<=1000);setProducts(all);}catch{setLoadError("Product list unavailable. Retry before allocating stock.");}finally{setLoading(false);}},[]);
  React.useEffect(()=>{void loadProducts();},[loadProducts]);

  const packs = products.find((p) => p.id === productId)?.packs ?? [];

  const save = async () => {
    if(busy)return;
    setSaveError("");
    if(!mfgDate||!bestBefore||mfgDate>new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})||bestBefore<=mfgDate||bestBefore<new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})){setSaveError("Enter the actual manufacturing date and a future best-before date.");return;}
    if(!qty.trim()||!Number.isInteger(Number(qty))||Number(qty)<0||Number(qty)>100000){setSaveError("Enter a whole-number online stock quantity from 0 to 100,000.");return;}
    setBusy(true);
    try{const { ok, data } = await api<{ error?: string }>("/api/admin/batches", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        productId,
        packId,
        batchCode: batchCode.trim(),
        mfgDate,
        bestBefore,
        qty: Number(qty || 0),
        note: note.trim() || undefined,
      }),
    });
    if (ok) {
      toast.success(`Batch ${batchCode.trim()} created — online stock recorded`);
      onSaved();
    } else setSaveError(data.error ?? "Could not create the batch");
    }catch{setSaveError("Connection interrupted. Refresh online stock before retrying to check whether the batch was saved.");}finally{setBusy(false);}
  };

  return (
    <Dialog open onOpenChange={(o) => {if(!o&&!busy)onClose();}}>
      <DialogContent className="rd15-editor max-w-lg rounded-2xl bg-background" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle className="font-display text-xl text-forest">Allocate online stock</DialogTitle>
        </DialogHeader>
        <div className="space-y-3"><p className="text-sm text-muted-foreground">Record only the packs reserved for online sale. Enter the batch and dates from the actual package label.</p>{loadError&&<div role="alert" className="rounded border p-3">{loadError}<Button size="sm" variant="outline" onClick={()=>void loadProducts()}>Retry</Button></div>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="text-xs text-muted-foreground">Product</Label>
              <Select
                value={productId}
                onValueChange={(v) => {
                  setProductId(v);
                  setPackId("");
                }}
                disabled={loading||!!loadError}
              >
                <SelectTrigger className="mt-1 bg-card" aria-label="Product">
                  <SelectValue placeholder={loading ? "Loading…" : "Choose product"} />
                </SelectTrigger>
                <SelectContent>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Pack (variant)</Label>
              <Select value={packId} onValueChange={setPackId} disabled={!productId}>
                <SelectTrigger className="mt-1 bg-card" aria-label="Pack">
                  <SelectValue placeholder={productId ? "Choose pack" : "Pick a product first"} />
                </SelectTrigger>
                <SelectContent>
                  {packs.map((pk) => (
                    <SelectItem key={pk.id} value={pk.id}>
                      {pk.label}
                      {pk.sku ? ` · ${pk.sku}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Batch code (lot no.)</Label>
              <Input
                className="mt-1 bg-card"
                aria-label="Batch code" value={batchCode}
                onChange={(e) => setBatchCode(e.target.value.toUpperCase())}
                placeholder="e.g. GO-2405-A"
                maxLength={40}
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Quantity (units)</Label>
              <Input
                className="mt-1 bg-card"
                type="number"
                min={0}
                max={100000}
                aria-label="Online stock quantity" value={qty}
                onChange={(e) => setQty(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Manufacturing date</Label>
              <Input className="mt-1 bg-card" type="date" aria-label="Manufacturing date" value={mfgDate} onChange={(e) => setMfgDate(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Best before</Label>
              <Input
                className="mt-1 bg-card"
                type="date"
                aria-label="Best before" value={bestBefore}
                onChange={(e) => setBestBefore(e.target.value)}
              />
              <p className="mt-0.5 text-[0.65rem] text-muted-foreground">
                Both dates are required for online food stock. Past-dated lots cannot be sold.
              </p>
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs text-muted-foreground">Note (optional)</Label>
              <Input
                className="mt-1 bg-card"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. 12 packs allocated from physical store"
                maxLength={200}
              />
            </div>
          </div>
          {saveError&&<p role="alert" className="rounded border border-destructive/40 p-3 text-sm text-destructive">{saveError}</p>}
          <Button
            className="w-full rounded-full bg-leaf-dark text-cream"
            disabled={busy || loading || !!loadError || !productId || !packId || batchCode.trim().length < 2}
            onClick={() => void save()}
          >
            {busy ? "Creating…" : "Create batch"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
