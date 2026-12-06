"use client";

// Promotions & coupons (Section 2): create coupons with validity, usage
// limits, minimum order value and discounts; toggle/deactivate.
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Toolbar, EmptyRow, Loading, api, rupees, fmtDay } from "./shared";
import { Plus, TicketPercent, Trash2 } from "lucide-react";
import {couponStatus, type CouponStatus} from "@/lib/coupon-status";

type Coupon = {
  id: string;
  code: string;
  kind: "flat" | "pct";
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
  maxUses: number | null;
  usedCount: number;
  validFrom: string | null;
  validTo: string | null;
  active: boolean;
  createdAt: string;
  minDeliveredOrders?:number;eligibleCustomerIds?:string[];
  audience:"all"|"first"|"repeat";perCustomerLimit:number|null;eligibleCategory:string|null;eligibleProductId:string|null;
};

export function CouponsTab({request=api,canManage=true}:{request?:typeof api;canManage?:boolean}={}) {
  const [rows, setRows] = React.useState<Coupon[]>([]);
  const [products,setProducts]=React.useState<{id:string;name:string;category:string}[]>([]);
  const [categories,setCategories]=React.useState<string[]>([]);
  const [q, setQ] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [error,setError]=React.useState(false);
  const [status,setStatus]=React.useState<CouponStatus|"all">("all");
  const sequence=React.useRef(0);
  const [editing,setEditing]=React.useState<string|null>(null);
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({
    code: "",
    kind: "flat" as "flat" | "pct",
    value: 50,
    minSubtotal: 499,
    maxDiscount: "",
    maxUses: "",
    audience:"all" as Coupon["audience"],perCustomerLimit:"",eligibleCategory:"",eligibleProductId:"",
    validFrom:"",
    validTo: "",
  });
  const [busy, setBusy] = React.useState(false);
  const [customerSearch,setCustomerSearch]=React.useState("");const [customerChoices,setCustomerChoices]=React.useState<{id:string;name:string;email:string}[]>([]);const [customerLabels,setCustomerLabels]=React.useState<Record<string,string>>({});
  const [eligibleIds,setEligibleIds]=React.useState<string[]>([]);const [minDeliveries,setMinDeliveries]=React.useState("0");
  const [privateOffer,setPrivateOffer]=React.useState(false);
  React.useEffect(()=>{if(!open||!privateOffer||customerSearch.trim().length<2){setCustomerChoices([]);return;}let alive=true;const timer=window.setTimeout(()=>{void request<{customers?:{id:string;name:string;email:string}[]}>(`/api/admin/coupons?customerSearch=${encodeURIComponent(customerSearch.trim())}`).then(r=>{if(alive)setCustomerChoices(r.data.customers??[]);}).catch(()=>{if(alive)setCustomerChoices([]);});},250);return()=>{alive=false;window.clearTimeout(timer);};},[open,privateOffer,customerSearch,request]);

  const load = React.useCallback(async () => {
    const seq=++sequence.current;setLoading(true);setError(false);
    try{const {ok,data}=await request<{ coupons: Coupon[];products:{id:string;name:string;category:string}[];categories:string[] }>(`/api/admin/coupons?q=${encodeURIComponent(q)}`);if(seq!==sequence.current)return;if(!ok||!Array.isArray(data.coupons))throw Error();setRows(data.coupons);setProducts(data.products??[]);setCategories(data.categories??[]);}catch{if(seq===sequence.current)setError(true);}finally{if(seq===sequence.current)setLoading(false);}
  }, [q,request]);

  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), q ? 300 : 0);
    return () => {window.clearTimeout(t);sequence.current++;};
  }, [load, q]);

  const create = async () => {
    if(busy||!canManage)return;
    if(privateOffer&&!eligibleIds.length){toast.error("Select at least one eligible customer");return;}
    setBusy(true);
    try{
    const { ok, data } = await request<{ error?: string }>(editing?"/api/admin/coupons?id="+editing:"/api/admin/coupons", {
      method: editing?"PATCH":"POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        code: form.code.toUpperCase(),
        kind: form.kind,
        value: Number(form.value),
        minSubtotal: Number(form.minSubtotal || 0),
        maxDiscount: form.maxDiscount ? Number(form.maxDiscount) : editing?null:undefined,
        maxUses: form.maxUses ? Number(form.maxUses) : editing?null:undefined,
        validFrom:form.validFrom||(editing?"":undefined),
        validTo: form.validTo || (editing?"":undefined),
        active: editing?undefined:true,
        minDeliveredOrders:Number(minDeliveries||0),eligibleCustomerIds:privateOffer?eligibleIds:[],audience:form.audience,perCustomerLimit:form.perCustomerLimit?Number(form.perCustomerLimit):null,eligibleCategory:form.eligibleCategory||null,eligibleProductId:form.eligibleProductId||null,
      }),
    });
    if (ok) {
      toast.success(editing?"Coupon updated":"Coupon created");
      setOpen(false);
      void load();
    } else toast.error(data.error ?? "Could not save the coupon");
    }catch{toast.error("Connection interrupted. Refresh the coupon register before retrying.");}finally{setBusy(false);}
  };
  const asOf=Date.now();const visible=rows.filter(c=>status==="all"||couponStatus(c,asOf)===status);

  return (
    <div className="space-y-3">
      {!loading&&!error&&<div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{(["active","scheduled","expired","exhausted","paused"] as const).map(s=><button type="button" key={s} aria-pressed={status===s} onClick={()=>setStatus(v=>v===s?"all":s)} className="rd15-kpi rounded-lg border bg-card p-3 text-left capitalize"><p className="text-xs text-muted-foreground">{s}</p><p className="text-xl font-semibold tabular-nums">{rows.filter(c=>couponStatus(c,asOf)===s).length}</p></button>)}</div>}
      <Toolbar
        q={q}
        setQ={setQ}
        placeholder="Search coupon code…"
        extra={canManage&&
          <Button size="sm" className="rounded-full bg-leaf-dark text-cream" onClick={() => {setEditing(null);setPrivateOffer(false);setEligibleIds([]);setMinDeliveries("0");setCustomerSearch("");setForm({code:"",kind:"flat",value:50,minSubtotal:499,maxDiscount:"",maxUses:"",validFrom:"",validTo:"",audience:"all",perCustomerLimit:"",eligibleCategory:"",eligibleProductId:""});setOpen(true);}}>
            <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />
            New coupon
          </Button>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><label>Coupon status <select aria-label="Coupon status" className="rounded border bg-card p-2 capitalize" value={status} onChange={e=>setStatus(e.target.value as CouponStatus|"all")}>{["all","active","scheduled","expired","exhausted","paused"].map(s=><option key={s}>{s}</option>)}</select></label><Button size="sm" variant="outline" onClick={()=>void load()}>Refresh</Button></div>
      {error?<div role="alert" className="rounded border p-4">Coupon data unavailable. Refresh before making changes.</div>:loading ? (
        <Loading />
      ) : (
        <div className="rd15-register min-w-0 overflow-x-auto rounded-xl border border-border/70 bg-card shadow-sm">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Discount</th>
                <th className="px-4 py-2.5 text-right">Min order</th>
                <th className="px-4 py-2.5 text-right">Uses</th>
                <th className="px-4 py-2.5">Valid till</th>
                <th className="px-4 py-2.5">State</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <EmptyRow colSpan={7} text="No matching coupons." />
              ) : (
                visible.map((c) => (
                  <tr key={c.id} className="border-b border-border/40 last:border-0">
                    <td className="px-4 py-2.5">
                      <span className="flex items-center gap-1.5 font-mono font-bold text-forest">
                        <TicketPercent className="h-3.5 w-3.5 text-gold-dark" aria-hidden />
                        {c.code}
                      </span><p className="text-xs text-muted-foreground">{c.audience==="first"?"First order":c.audience==="repeat"?"Returning customer":"All customers"}{c.perCustomerLimit?` · ${c.perCustomerLimit}/account`:""}{c.eligibleCategory?` · ${c.eligibleCategory}`:""}{c.eligibleProductId?" · Selected product":""}{c.minDeliveredOrders?` · ${c.minDeliveredOrders}+ deliveries`:""}{c.eligibleCustomerIds?.length?` · ${c.eligibleCustomerIds.length} selected accounts`:""}</p>
                    </td>
                    <td className="px-4 py-2.5 text-forest/85">
                      {c.kind === "flat" ? rupees(c.value) : `${c.value}%`}
                      {c.maxDiscount ? <span className="text-xs text-muted-foreground"> ≤ {rupees(c.maxDiscount)}</span> : null}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-forest/85">
                      {c.minSubtotal ? rupees(c.minSubtotal) : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-forest/85">
                      {c.usedCount}
                      {c.maxUses ? ` / ${c.maxUses}` : ""}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {c.validTo ? fmtDay(c.validTo) : "no expiry"}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          couponStatus(c,asOf)==="active" ? "bg-leaf/15 text-leaf-dark" : "bg-espresso/10 text-forest/60"
                        }`}
                      >
                        {couponStatus(c,asOf)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      {canManage?<div className="flex justify-end gap-1"><Button size="sm" variant="outline" onClick={()=>{setEditing(c.id);setPrivateOffer(Boolean(c.eligibleCustomerIds?.length));setEligibleIds(c.eligibleCustomerIds??[]);setMinDeliveries(String(c.minDeliveredOrders??0));setCustomerSearch("");setForm({audience:c.audience??"all",perCustomerLimit:c.perCustomerLimit==null?"":String(c.perCustomerLimit),eligibleCategory:c.eligibleCategory??"",eligibleProductId:c.eligibleProductId??"",code:c.code,kind:c.kind,value:c.value,minSubtotal:c.minSubtotal,maxDiscount:c.maxDiscount===null?"":String(c.maxDiscount),maxUses:c.maxUses===null?"":String(c.maxUses),validFrom:c.validFrom?new Date(+new Date(c.validFrom)+19800000).toISOString().slice(0,10):"",validTo:c.validTo?new Date(+new Date(c.validTo)+19800000).toISOString().slice(0,10):""});setOpen(true);}}>Edit</Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 rounded-full"
                          disabled={busy} onClick={async () => {
                            if(busy)return;setBusy(true);try{
                            const { ok, data } = await request<{ error?: string }>(`/api/admin/coupons?id=${c.id}`, {
                              method: "PATCH",
                              headers: { "content-type": "application/json" },
                              body: JSON.stringify({ active: !c.active }),
                            });
                            if (ok) {
                              toast.success(c.active ? "Coupon paused" : "Coupon re-activated");
                              void load();
                            } else toast.error(data.error ?? "Failed");
                            }catch{toast.error("Connection interrupted. Refresh before retrying.");}finally{setBusy(false);}
                          }}
                        >
                          {c.active ? "Pause" : "Activate"}
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive"
                          aria-label={`Delete ${c.code}`} disabled={busy}
                          onClick={async () => {
                            if(busy)return;
                            if (!window.confirm(`Delete coupon ${c.code}? (used coupons get deactivated instead)`)) return;
                            setBusy(true);try{
                            const { ok, data } = await request<{ error?: string; deleted?: boolean; deactivated?: boolean }>(
                              `/api/admin/coupons?id=${c.id}`,
                              { method: "DELETE" }
                            );
                            if (ok) {
                              toast.success(data.deactivated ? "Deactivated (has usage)" : "Coupon deleted");
                              void load();
                            } else toast.error(data.error ?? "Failed");
                            }catch{toast.error("Connection interrupted. Refresh before retrying.");}finally{setBusy(false);}
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        </Button>
                      </div>:<span className="text-xs text-muted-foreground">View only</span>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {canManage && open && (
        <Dialog open onOpenChange={(o) => {if(!o&&!busy)setOpen(false);}}>
          <DialogContent className="rd15-editor max-h-[90dvh] max-w-lg overflow-y-auto rounded-2xl bg-background" showCloseButton={!busy}>
            <DialogHeader>
              <DialogTitle className="font-display text-lg text-forest">{editing?"Edit coupon":"New coupon"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="coupon-code" className="text-xs text-muted-foreground">Code (A–Z, 0–9)</Label>
                  <Input
                    id="coupon-code" maxLength={20} className="mt-1 bg-card font-mono uppercase"
                    disabled={Boolean(editing)} value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })}
                    placeholder="FESTIVE10"
                  />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Kind</Label>
                  <Select disabled={Boolean(editing)} value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v as "flat" | "pct" })}>
                    <SelectTrigger className="mt-1 bg-card">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="flat">Flat ₹ off</SelectItem>
                      <SelectItem value="pct">Percent off</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="coupon-value" className="text-xs text-muted-foreground">{form.kind === "flat" ? "Value (₹)" : "Value (%)"}</Label>
                  <Input id="coupon-value" className="mt-1 bg-card" type="number" value={form.value} onChange={(e) => setForm({ ...form, value: Number(e.target.value) })} />
                </div>
                <div>
                  <Label htmlFor="coupon-minimum" className="text-xs text-muted-foreground">Min order (₹)</Label>
                  <Input id="coupon-minimum" className="mt-1 bg-card" type="number" value={form.minSubtotal} onChange={(e) => setForm({ ...form, minSubtotal: Number(e.target.value) })} />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Max discount (₹, optional)</Label>
                  <Input className="mt-1 bg-card" type="number" value={form.maxDiscount} onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })} />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Max uses (optional)</Label>
                  <Input className="mt-1 bg-card" type="number" value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: e.target.value })} />
                </div>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Valid from (optional)</Label><Input className="mt-1 bg-card" type="date" value={form.validFrom} onChange={e=>setForm({...form,validFrom:e.target.value})}/><Label className="text-xs text-muted-foreground">Valid till (optional)</Label>
                <Input className="mt-1 bg-card" type="date" value={form.validTo} onChange={(e) => setForm({ ...form, validTo: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2 border-t pt-3"><label className="text-xs">Customer eligibility<select className="mt-1 block w-full rounded border bg-card p-2 text-sm" value={form.audience} onChange={e=>setForm({...form,audience:e.target.value as Coupon["audience"]})}><option value="all">All customers</option><option value="first">First order only</option><option value="repeat">Previous delivered order</option></select></label><label className="text-xs">Max uses per account<Input type="number" min="1" max="1000" value={form.perCustomerLimit} onChange={e=>setForm({...form,perCustomerLimit:e.target.value})}/></label><label className="text-xs">Eligible category<select className="mt-1 block w-full rounded border bg-card p-2 text-sm" value={form.eligibleCategory} onChange={e=>setForm({...form,eligibleCategory:e.target.value,eligibleProductId:""})}><option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label><label className="text-xs">Eligible product<select className="mt-1 block w-full rounded border bg-card p-2 text-sm" value={form.eligibleProductId} onChange={e=>setForm({...form,eligibleProductId:e.target.value})}><option value="">All eligible products</option>{products.filter(p=>!form.eligibleCategory||p.category===form.eligibleCategory).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div><div className="space-y-2 rounded border p-3"><Label htmlFor="coupon-min-deliveries">Minimum previous delivered orders</Label><Input id="coupon-min-deliveries" type="number" min="0" max="1000" value={minDeliveries} onChange={e=>setMinDeliveries(e.target.value)}/><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={privateOffer} onChange={e=>setPrivateOffer(e.target.checked)}/>Restrict to selected customer accounts</label>{privateOffer&&<><Input aria-label="Search eligible customers" placeholder="Search verified customer name or email" value={customerSearch} onChange={e=>setCustomerSearch(e.target.value)}/>{customerChoices.map(c=><Button key={c.id} type="button" variant="outline" size="sm" disabled={eligibleIds.includes(c.id)||eligibleIds.length>=100} onClick={()=>{setEligibleIds(ids=>[...ids,c.id]);setCustomerLabels(old=>({...old,[c.id]:c.name+" ("+c.email+")"}));}}>{c.name} · {c.email}</Button>)}{eligibleIds.map(id=><div key={id} className="flex items-center justify-between gap-2 rounded bg-secondary p-2 text-xs"><span className="break-all">{customerLabels[id]??id}</span><Button type="button" size="sm" variant="ghost" onClick={()=>setEligibleIds(ids=>ids.filter(v=>v!==id))}>Remove</Button></div>)}</>}</div><p className="text-xs text-muted-foreground">Restricted offers require every basket item to qualify. Account limits apply to signed-in website customers and non-cancelled orders, including pending payments. No coupon stacking.</p>
              <Button className="w-full rounded-full bg-leaf-dark text-cream" disabled={busy || form.code.length < 3} onClick={create}>
                {busy?"Saving…":editing?"Save coupon":"Create coupon"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
