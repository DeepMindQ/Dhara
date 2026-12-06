"use client";

// Payment management + reconciliation (Section 2/4): transaction ledger with
// gateway references; reconcile successful payments with charges, GST on
// charges, net settlement and bank reference.
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RefreshCw } from "lucide-react";
import { StatusChip, Toolbar, Pager, EmptyRow, Loading, api, rupees, fmtDate } from "./shared";

type PaymentRow = {
  id: string;
  method: string;
  gateway: string | null;
  gatewayOrderId: string | null;
  gatewayPaymentId: string | null;
  amount: number;
  status: string;
  failureReason: string | null;
  charges: number | null;
  chargesGst: number | null;
  netSettlement: number | null;
  feePaise: number | null;
  feeTaxPaise: number | null;
  expectedNetPaise: number | null;
  bankNetPaise: number | null;
  adjustments?: {id:string;kind:string;amountPaise:number;reference:string}[];
  settlementDate: string | null;
  settlementRef: string | null;
  reconciled: boolean;
  createdAt: string;
  order: { orderNo: string; customerName: string; status: string };
};

const exactMoney=(paise:number|null)=>paise===null?"—":(paise/100).toLocaleString("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:2,maximumFractionDigits:2});
export function PaymentsTab({canManage=true,initialStatus="all"}:{canManage?:boolean;initialStatus?:string}={}) {
  const [rows, setRows] = React.useState<PaymentRow[]>([]);
  const [total, setTotal] = React.useState(0);
  const [status, setStatus] = React.useState(initialStatus);
  const [q, setQ] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [open, setOpen] = React.useState<PaymentRow | null>(null);
  const [charges, setCharges] = React.useState("0");
  const [chargesGst, setChargesGst] = React.useState("");
  const [net, setNet] = React.useState("0");
  const [ref, setRef] = React.useState("");
  const [date,setDate]=React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [syncing, setSyncing] = React.useState<string | null>(null);
  const pageSize = 20;

  const load = React.useCallback(async () => {
    setLoading(true);
    const { data } = await api<{ payments: PaymentRow[]; total: number }>(
      `/api/admin/payments?q=${encodeURIComponent(q)}&status=${status}&page=${page}&pageSize=${pageSize}`
    );
    setRows(data.payments ?? []);
    setTotal(data.total ?? 0);
    setLoading(false);
  }, [q, status, page]);

  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), q ? 300 : 0);
    return () => window.clearTimeout(t);
  }, [load, q]);

  const reconcile = async () => {
    if (!open) return;
    setBusy(true);
    const { ok, data } = await api<{ error?: string }>(`/api/admin/payments?id=${open.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "reconcile",
        charges: charges || "0",
        chargesGst: chargesGst || "0",
        netSettlement: net,
        settlementRef: ref,
        settlementDate: date,
      }),
    });
    setBusy(false);
    if (ok) {
      toast.success("Payment reconciled");
      setOpen(null);
      void load();
    } else toast.error(data.error ?? "Reconciliation failed");
  };

  // Pull charges, GST on charges and net settlement straight from Razorpay.
  const syncGateway = async (p: PaymentRow) => {
    setSyncing(p.id);
    const { ok, data } = await api<{ error?: string }>(`/api/admin/payments?id=${p.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "sync" }),
    });
    setSyncing(null);
    if (ok) {
      toast.success("Gateway fees synced — bank settlement remains unverified");
      void load();
    } else toast.error(data.error ?? "Sync failed");
  };

  const recordCollection=async(p:PaymentRow)=>{
    const reference=window.prompt("Enter verified COD courier receipt / UPI transaction reference");
    if(!reference?.trim())return;
    setBusy(true);
    const {ok,data}=await api<{error?:string}>(`/api/admin/payments?id=${p.id}`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({action:"collect",reference:reference.trim()})});
    setBusy(false);
    if(ok){toast.success("Collection recorded; bank reconciliation still required");void load();}else toast.error(data.error??"Could not record collection");
  };
  const addAdjustment=async(p:PaymentRow)=>{
    const kind=window.prompt("Adjustment type: refund, debit or credit");if(!kind||!["refund","debit","credit"].includes(kind))return;
    const amount=window.prompt("Actual adjustment in rupees (two decimals)"),reference=window.prompt("Unique settlement line reference"),evidence=window.prompt("Provider/bank statement evidence");if(!amount||!reference||!evidence)return;
    const refundId=kind==="refund"?window.prompt("Completed internal refund ID"):undefined;
    if(kind==="refund"&&!refundId)return;
    const {ok,data}=await api<{error?:string}>(`/api/admin/payments?id=${p.id}`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({action:"adjustment",kind,amount,reference,evidence,refundId})});
    if(ok){toast.success("Adjustment recorded");setOpen(null);void load();}else toast.error(data.error??"Adjustment failed");
  };
  const canSync = (p: PaymentRow) =>
    p.gateway === "razorpay" &&
    Boolean(p.gatewayPaymentId) &&
    !p.gatewayPaymentId!.startsWith("sim_") &&
    ["success","partially_refunded","refunded"].includes(p.status);

  return (
    <div className="space-y-3">
      <Toolbar
        q={q}
        setQ={setQ}
        placeholder="Search payment id, order no, customer…"
        statuses={["unreconciled","created", "pending", "success", "failed", "partially_refunded","refunded"]}
        status={status}
        setStatus={setStatus}
      />
      {loading ? (
        <Loading />
      ) : (
        <>
          <div className="rd15-register min-w-0 overflow-x-auto rounded-xl border border-border/70 bg-card shadow-sm">
            <table className="w-full min-w-[880px] text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2.5">Payment</th>
                  <th className="px-4 py-2.5">Order</th>
                  <th className="px-4 py-2.5">Method</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5 text-right">Charges</th>
                  <th className="px-4 py-2.5 text-right">GST</th>
                  <th className="px-4 py-2.5 text-right">Net settlement</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Reconciled</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <EmptyRow colSpan={10} text="No payments match." />
                ) : (
                  rows.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => {
                        if (!canManage || !["success","partially_refunded","refunded"].includes(p.status)) return;
                        setOpen(p);
                        setCharges(p.feePaise===null?"0":((p.feePaise-(p.feeTaxPaise??0))/100).toFixed(2));
                        setChargesGst(((p.feeTaxPaise??0)/100).toFixed(2));
                        setNet(p.bankNetPaise===null?"":(p.bankNetPaise/100).toFixed(2));
                        setRef(p.reconciled?p.settlementRef??"":"");
                        setDate("");
                      }}
                      className={`border-b border-border/40 last:border-0 hover:bg-secondary/30 ${canManage&&["success","partially_refunded","refunded"].includes(p.status) ? "cursor-pointer" : ""}`}
                    >
                      <td className="px-4 py-2.5">
                        <p className="font-mono text-xs text-forest/80">
                          {p.gatewayPaymentId ?? p.gatewayOrderId ?? p.id.slice(-8)}
                        </p>
                        <p className="text-xs text-muted-foreground">{fmtDate(p.createdAt)}</p>
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-forest">{p.order.orderNo}</td>
                      <td className="px-4 py-2.5 text-xs uppercase text-muted-foreground">
                        {p.method}
                        {p.gateway ? ` · ${p.gateway}` : ""}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-forest">
                        {rupees(p.amount)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-forest/85">
                        {exactMoney(p.feePaise===null?null:p.feePaise-(p.feeTaxPaise??0))}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-forest/85">
                        {exactMoney(p.feeTaxPaise)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-forest/85">
                        {exactMoney(p.bankNetPaise)}{p.bankNetPaise===null&&p.expectedNetPaise!==null&&<p className="text-xs text-muted-foreground">Expected {exactMoney(p.expectedNetPaise)}</p>}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusChip status={p.status} />
                        {p.failureReason && (
                          <p className="text-xs text-destructive">{p.failureReason}</p>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {["success","partially_refunded","refunded"].includes(p.status) ? (
                          p.reconciled ? (
                            <span className="rounded-full bg-leaf/15 px-2.5 py-0.5 text-xs font-bold text-leaf-dark">yes</span>
                          ) : (
                            <span className="rounded-full bg-gold/15 px-2.5 py-0.5 text-xs font-bold text-gold-dark">pending</span>
                          )
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex justify-end">
                          {canManage&&canSync(p) ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 rounded-full"
                              disabled={syncing === p.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                void syncGateway(p);
                              }}
                              aria-label={`Sync ${p.order.orderNo} from Razorpay`}
                            >
                              <RefreshCw
                                className={`mr-1 h-3.5 w-3.5 ${syncing === p.id ? "animate-spin" : ""}`}
                                aria-hidden
                              />
                              Sync
                            </Button>
                          ) : canManage&&p.status==="pending"&&p.order.status==="delivered"&&["cod","upi"].includes(p.method) ? (
                            <Button size="sm" variant="outline" disabled={busy} onClick={e=>{e.stopPropagation();void recordCollection(p);}}>Record collection</Button>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={pageSize} total={total} onPage={setPage} />
          <p className="text-xs text-muted-foreground">
            {canManage?"Click a successful payment to reconcile it — enter gateway charges, GST on charges and the bank settlement reference.":"Read-only access — collection and reconciliation require payment management permission."}
          </p>
        </>
      )}

      {canManage && open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(null)}>
          <DialogContent className="rd15-editor max-w-md rounded-2xl bg-background">
            <DialogHeader>
              <DialogTitle className="font-display text-lg text-forest">
                Reconcile — {open.order.orderNo}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-2.5 text-sm">
              <p className="rounded-xl border border-border/70 bg-secondary/30 p-3 text-forest/85">
                Gross {rupees(open.amount)} · {open.method}
                {open.gatewayPaymentId ? ` · ${open.gatewayPaymentId}` : ""}
                <br />
                Customer {open.order.customerName}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs text-muted-foreground">Gateway charges (₹)</Label>
                  <Input className="mt-1 bg-card" type="number" step="0.01" min="0" value={charges} onChange={(e) => setCharges(e.target.value)} />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">GST on charges (₹)</Label>
                  <Input className="mt-1 bg-card" type="number" step="0.01" min="0" value={chargesGst} onChange={(e) => setChargesGst(e.target.value)} placeholder="Actual GST" />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Net settlement (₹)</Label>
                  <Input className="mt-1 bg-card" type="number" step="0.01" min="0" value={net} onChange={(e) => setNet(e.target.value)} />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Bank reference (UTR)</Label>
                  <Input className="mt-1 bg-card" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="UTR…" />
                </div>
              </div>
              <div className="space-y-1"><Label>Settlement adjustments</Label>{open.adjustments?.map(a=><p key={a.id} className="text-xs">{a.kind} · {exactMoney(a.amountPaise)} · {a.reference}</p>)}{!open.reconciled&&<Button variant="outline" size="sm" onClick={()=>void addAdjustment(open)}>Record statement adjustment</Button>}</div>
              <div><Label className="text-xs text-muted-foreground">Actual bank credit date</Label><Input type="date" value={date} onChange={e=>setDate(e.target.value)}/></div>
              <Button className="w-full rounded-full bg-leaf-dark text-cream" disabled={busy || open.reconciled || !date || !ref.trim() || !net} onClick={reconcile}>
                Save reconciliation
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
