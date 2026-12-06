"use client";

// Product management (Section 2): list with search, full editor dialog
// (variants with SKU/MRP/stock/pricing, tax, category, visibility),
// create, activate/deactivate and delete (auto-deactivates when history).
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Pencil, Plus, Trash2, Eye, EyeOff, ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Toolbar, Pager, EmptyRow, Loading, api, rupees } from "./shared";

type Pack = {
  id: string;
  label: string;
  sub?: string;
  price: number;
  perUnit?: string;
  sku?: string;
  mrp?: number;
  costText?:string;
};

type AdminProduct = {
  id: string;
  updatedAt?:string;
  slug: string;
  name: string;
  tagline?: string | null;
  description?: string | null;
  category: string;
  material?: string | null;
  source?: string | null;
  image: string;
  gallery?:string[];
  unit: string;
  featured: boolean;
  isActive: boolean;
  taxRate: number;
  sortOrder: number;
  packs: Pack[];
  stockByPack?:Record<string,number>;
  costByPack?:Record<string,number|null>;
  ingredients?: string | null;
  allergens?: string | null;
  storageNote?: string | null;
  netQty?: string | null;
  hsnCode?: string | null;
  fssaiLicence?: string | null;
};

export function ProductsTab({request=api,demo=false,canManage=true}:{request?:typeof api;demo?:boolean;canManage?:boolean}={}) {
  const [rows, setRows] = React.useState<AdminProduct[]>([]);
  const [total, setTotal] = React.useState(0);
  const [category,setCategory]=React.useState("");
  const [active,setActive]=React.useState("");
  const [categories,setCategories]=React.useState<{name:string;count:number}[]>([]);
  const [q, setQ] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [error,setError]=React.useState(false);
  const latest=React.useRef(0);
  const [edit, setEdit] = React.useState<AdminProduct | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [rowBusy,setRowBusy]=React.useState(false);
  const [rowError,setRowError]=React.useState("");
  const pageSize = 50;

  const load = React.useCallback(async () => {
    const seq=++latest.current;
    setLoading(true);setError(false);
    try{
      const {ok,data}=await request<{products:AdminProduct[];total:number;categories:{name:string;count:number}[]}>(`/api/admin/products?q=${encodeURIComponent(q)}&page=${page}&pageSize=${pageSize}&category=${encodeURIComponent(category)}&active=${active}`);
      if(seq!==latest.current)return;
      if(!ok||!Array.isArray(data.products))throw Error("Unavailable");
      setRows(data.products);setCategories(data.categories??[]);setTotal(data.total??0);
    }catch{if(seq===latest.current)setError(true);}finally{if(seq===latest.current)setLoading(false);}
  }, [q, page,category,active,request]);

  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), q ? 300 : 0);
    return () => {window.clearTimeout(t);latest.current++;};
  }, [load, q]);

  return (
    <div className="space-y-3">
      {rowError&&<p role="alert" className="rounded border p-3 text-sm text-destructive">{rowError}</p>}
      {!canManage&&<p className="rounded border bg-card p-2 text-sm text-muted-foreground" role="status">Read-only access — contact an authorised employee to make changes.</p>}
      {!loading&&!error&&<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Catalogue records",total],["Visible on this page",rows.filter(p=>p.isActive).length],["Hidden on this page",rows.filter(p=>!p.isActive).length],["Variants on this page",rows.reduce((n,p)=>n+p.packs.length,0)]].map(([label,value])=><div key={label} className="rd15-kpi min-w-0 rounded-lg border bg-card p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="break-words text-xl font-semibold tabular-nums">{value}</p></div>)}</div>}
      <div className="flex flex-wrap gap-2"><select aria-label="Filter category" className="rounded border bg-card p-2 text-sm" value={category} onChange={e=>{setCategory(e.target.value);setPage(1);}}><option value="">All categories</option>{categories.map(c=><option key={c.name}>{c.name}</option>)}</select><select aria-label="Filter visibility" className="rounded border bg-card p-2 text-sm" value={active} onChange={e=>{setActive(e.target.value);setPage(1);}}><option value="">All visibility</option><option value="active">Visible</option><option value="inactive">Hidden</option></select></div>
      <Toolbar
        q={q}
        setQ={value=>{setQ(value);setPage(1);}}
        placeholder="Search products…"
        extra={canManage&&
          <Button size="sm" className="rounded-full bg-leaf-dark text-cream" disabled={rowBusy} onClick={() => setCreating(true)}>
            <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />
            New product
          </Button>
        }
      />

      {error ? <div role="alert" className="rounded-xl border p-6"><p>Catalogue data could not be loaded. No figures are available.</p><Button variant="outline" onClick={()=>void load()} className="mt-2">Retry</Button></div> : loading ? (
        <Loading />
      ) : (
        <>
          <div className="rd15-register min-w-0 overflow-x-auto rounded-xl border border-border/70 bg-card shadow-sm">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Variants (SKU)</th>
                  <th className="px-4 py-2.5 text-right">Price range</th>
                  <th className="px-4 py-2.5 text-right">Tax</th>
                  <th className="px-4 py-2.5">State</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <EmptyRow colSpan={7} text="No products match." />
                ) : (
                  rows.map((p) => (
                    <tr key={p.id} className="border-b border-border/40 last:border-0">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3"><img src={p.image} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-lg border object-contain"/><div><p className="font-semibold text-forest">{p.name}</p><p className="text-xs text-muted-foreground">{p.slug}</p></div></div>
                      </td>
                      <td className="px-4 py-2.5 text-forest/80">{p.category}</td>
                      <td className="px-4 py-2.5">
                        <span className="text-xs text-forest/80">
                          {p.packs.map((pk) => `${pk.label} · ${pk.sku ?? "—"}`).join(" | ")}
                        </span>
                        <div className="mt-1 flex flex-wrap gap-1">{p.packs.map(pk=>{const stock=p.stockByPack?.[pk.id];return <span key={pk.id} className={"rounded border px-1.5 py-0.5 text-[10px] "+(stock===undefined?"text-muted-foreground":stock===0?"text-destructive":"text-leaf-dark")}>{pk.label}: {stock===undefined?"Not available":stock+" sellable"}</span>;})}</div><p className="mt-1 text-[0.65rem] text-muted-foreground">Eligible batch stock · manage in Inventory</p>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{p.packs.length?rupees(Math.min(...p.packs.map(pk=>pk.price)))+(p.packs.length>1?" – "+rupees(Math.max(...p.packs.map(pk=>pk.price))):""):"—"}</td><td className="px-4 py-2.5 text-right tabular-nums text-forest/80">{p.taxRate}%</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            p.isActive ? "bg-leaf/15 text-leaf-dark" : "bg-destructive/10 text-destructive"
                          }`}
                        >
                          {p.isActive ? "active" : "hidden"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        {canManage?<div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Edit ${p.name}`} disabled={rowBusy} onClick={() => setEdit(p)}>
                            <Pencil className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            aria-label={p.isActive ? `Hide ${p.name}` : `Show ${p.name}`}
                            disabled={rowBusy}
                            onClick={async () => {
                              if(rowBusy)return;setRowBusy(true);setRowError("");try{const { ok, data } = await request<{ error?: string }>(`/api/admin/products/${p.id}`, {
                                method: "PATCH",
                                headers: { "content-type": "application/json" },
                                body: JSON.stringify({ isActive: !p.isActive }),
                              });
                              if (ok) {
                                toast.success(p.isActive ? "Product hidden from the storefront" : "Product live again");
                                void load();
                              } else setRowError(data.error ?? "Failed");
                              }catch{setRowError("Connection interrupted. Refresh the catalogue before retrying.");}finally{setRowBusy(false);}
                            }}
                          >
                            {p.isActive ? <EyeOff className="h-3.5 w-3.5" aria-hidden /> : <Eye className="h-3.5 w-3.5" aria-hidden />}
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-destructive"
                            aria-label={`Delete ${p.name}`}
                            disabled={rowBusy}
                            onClick={async () => {
                              if (rowBusy||!window.confirm(`Delete ${p.name}? Products with stock, orders or other history are hidden instead.`)) return;
                              setRowBusy(true);setRowError("");try{const { ok, data } = await request<{ error?: string; deactivated?: boolean }>(
                                `/api/admin/products/${p.id}`,
                                { method: "DELETE" }
                              );
                              if (ok) {
                                toast.success(data.deactivated ? "Related records retained — product hidden instead" : "Product deleted");
                                void load();
                              } else setRowError(data.error ?? "Failed");
                              }catch{setRowError("Connection interrupted. Refresh the catalogue before retrying.");}finally{setRowBusy(false);}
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
          <Pager page={page} pageSize={pageSize} total={total} onPage={setPage} />
        </>
      )}

      {canManage && (edit || creating) && (
        <ProductEditor
          request={request} demo={demo}
          product={edit}
          onClose={() => {
            setEdit(null);
            setCreating(false);
          }}
          onSaved={() => {
            setEdit(null);
            setCreating(false);
            void load();
          }}
        />
      )}
    </div>
  );
}

function ProductEditor({
  request,demo,product,
  onClose,
  onSaved,
}: {
  request:typeof api;demo:boolean;
  product: AdminProduct | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = React.useState({
    name: product?.name ?? "",
    slug: product?.slug ?? "",
    tagline: product?.tagline ?? "",
    description: product?.description ?? "",
    category: product?.category ?? "oils",
    material: product?.material ?? "",
    source: product?.source ?? "",
    image: product?.image ?? "/products/groundnut-oil.png",
    gallery:product?.gallery??[],
    unit: product?.unit ?? "L",
    featured: product?.featured ?? false,
    isActive:product?.isActive??false,
    taxRate: product?.taxRate ?? 5,
    sortOrder: product?.sortOrder ?? 50,
    ingredients: product?.ingredients ?? "",
    allergens: product?.allergens ?? "",
    storageNote: product?.storageNote ?? "",
    netQty: product?.netQty ?? "",
    hsnCode: product?.hsnCode ?? "",
    fssaiLicence: product?.fssaiLicence ?? "",
    packs: (product?.packs ?? [{ id: "1l", label: "1 Litre", sub: "1 L", price: 400 }]).map(pk=>({...pk,costText:product?.costByPack?.[pk.id]!=null?(product.costByPack[pk.id]!/100).toFixed(2):undefined})) as Pack[],
  });
  const [busy, setBusy] = React.useState(false);
  const [saveError,setSaveError]=React.useState("");
  // Auto-expand the compliance section when the product already carries label data.
  const [foodOpen, setFoodOpen] = React.useState(
    Boolean(
      product &&
        (product.ingredients ||
          product.allergens ||
          product.storageNote ||
          product.netQty ||
          product.hsnCode ||
          product.fssaiLicence)
    )
  );
  const editing = Boolean(product);
  const [registered,setRegistered]=React.useState<{key:string;label:string;active:boolean}[]>([]);React.useEffect(()=>{if(!demo)void request<{categories:{key:string;label:string;active:boolean}[]}>("/api/admin/product-categories").then(r=>{if(r.ok)setRegistered(r.data.categories);else setSaveError("Category register unavailable. Reopen the editor to retry.");}).catch(()=>setSaveError("Category register unavailable. Reopen the editor to retry."));},[demo,request]);
  const [uploading,setUploading]=React.useState(false);
  async function upload(file:File,additional=false){if(uploading||busy)return;setSaveError("");if(file.size>5*1024*1024){setSaveError("Image must be under 5 MB");return;}setUploading(true);try{const photo=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file);});const {ok,data}=await request<{url:string;error?:string}>("/api/admin/catalogue-media",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({photo})});if(!ok)throw Error(data.error??"Upload failed");setForm(f=>additional?{...f,gallery:f.gallery.includes(data.url)||f.image===data.url?f.gallery:[...f.gallery,data.url].slice(0,7)}:{...f,image:data.url,gallery:f.gallery.filter(x=>x!==data.url)});toast.success("Photo uploaded; save the product to publish");}catch(e){setSaveError((e as Error).message);}finally{setUploading(false);}}

  const setPack = (idx: number, patch: Partial<Pack>) =>
    setForm((f) => ({
      ...f,
      packs: f.packs.map((pk, i) => (i === idx ? { ...pk, ...patch } : pk)),
    }));

  const save = async () => {
    if(busy||uploading)return;
    setSaveError("");
    if(form.name.trim().length<2){setSaveError("Enter a product name of at least two characters.");return;}
    if(form.packs.length>8||form.packs.some(p=>!p.label.trim()||!Number.isFinite(p.price)||p.price<0.01||p.price>100000||Math.abs(p.price*100-Math.round(p.price*100))>0.000001||(p.mrp!==undefined&&(!Number.isFinite(p.mrp)||p.mrp<Math.max(1,p.price)||p.mrp>100000||Math.abs(p.mrp*100-Math.round(p.mrp*100))>0.000001)))){setSaveError("Each pack needs a label, a valid selling price and, if entered, an MRP at least equal to the selling price. Use at most two decimal places and eight packs.");return;}
    if(form.packs.some(p=>p.costText!==undefined&&p.costText!==""&&(!/^\d+(\.\d{1,2})?$/.test(p.costText)||Number(p.costText)>100000))){setSaveError("Enter a valid pack cost with at most two decimal places.");return;}
    setBusy(true);
    try{
    const url = editing ? `/api/admin/products/${product!.id}` : "/api/admin/products";
    const { ok, data } = await request<{ error?: string }>(url, {
      method: editing ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...form,
        ...(editing&&!demo&&product?.updatedAt?{expectedUpdatedAt:product.updatedAt}:{}),
        slug: form.slug || undefined,
        packs: form.packs.map((p) => ({
          ...p,
          ...(p.costText!==undefined?{costPaise:p.costText===""?null:Math.round(Number(p.costText)*100)}:{}),
          price: Number(p.price),
          mrp: p.mrp ? Number(p.mrp) : undefined,
        })),
      }),
    });
    if (ok) {
      toast.success(editing ? (demo?"Sample product saved":"Product saved — storefront updated") : "Product created");
      onSaved();
    } else {
      setSaveError(data.error ?? "Could not save the product");
    }
    }catch{setSaveError("Connection interrupted. Refresh the catalogue before retrying to check whether the change was saved.");}finally{setBusy(false);}
  };

  return (
    <Dialog open onOpenChange={(o) => {if(!o&&!busy&&!uploading)onClose();}}>
      <DialogContent className="rd15-editor dhara-product-editor rounded-2xl bg-background" showCloseButton={!busy&&!uploading}>
        <DialogHeader>
          <DialogTitle className="font-display text-xl text-forest">
            {editing ? `Edit — ${product!.name}` : "New product"}
          </DialogTitle>
          <DialogDescription>Manage catalogue details, photographs, pack prices and private costs. Online stock is allocated separately.</DialogDescription>
        </DialogHeader>
        <div className="dhara-product-editor-body min-h-0 overflow-y-auto pr-1"><div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-xs text-muted-foreground">Name</Label>
            <Input aria-label="Product name" className="mt-1 bg-card" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Slug (URL)</Label>
            <Input
              className="mt-1 bg-card"
              value={form.slug}
              disabled={editing}
              onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })}
              placeholder="auto from name"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Category</Label>
            {demo||!registered.length?<Input className="mt-1 bg-card" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}/>:<select aria-label="Product category" className="mt-1 w-full rounded border bg-card p-2 text-sm" value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{!registered.some(c=>c.key===form.category)&&<option value={form.category}>{form.category}</option>}{registered.filter(c=>c.active||c.key===form.category).map(c=><option key={c.key} value={c.key}>{c.label}{!c.active?" (archived)":""}</option>)}</select>}
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Product photograph</Label><Input aria-label="Upload product photograph" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading||busy} onChange={e=>{const file=e.target.files?.[0];if(file)void upload(file);e.target.value="";}}/><p className="text-xs text-muted-foreground">{uploading?"Uploading…":"JPG, PNG or WebP · up to 5 MB"}</p>
            <div className="mt-2 flex items-center gap-3 rounded-lg border p-2"><img src={form.image} alt="Current product photograph" className="h-20 w-20 shrink-0 rounded-md bg-card object-contain"/><p className="text-xs text-muted-foreground">Current image. Choose a new photograph only to replace it.</p></div>{demo&&<Input aria-label="Image path" className="mt-1 bg-card" value={form.image} onChange={e=>setForm({...form,image:e.target.value})}/>}
          </div>
          {!demo&&<div className="sm:col-span-2 space-y-2 rounded border p-3"><Label>Additional product images ({form.gallery.length}/7)</Label><Input aria-label="Upload additional product image" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy||uploading||form.gallery.length>=7} onChange={e=>{const file=e.target.files?.[0];if(file)void upload(file,true);e.target.value="";}}/><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{form.gallery.map((url,i)=><div key={url} className="space-y-1 rounded border p-1"><img src={url} alt={"Gallery image "+(i+1)} className="aspect-square w-full object-contain"/><Button size="sm" variant="outline" onClick={()=>setForm(f=>({...f,image:url,gallery:f.gallery.map(v=>v===url?f.image:v)}))}>Set primary</Button><Button size="sm" variant="ghost" onClick={()=>setForm(f=>({...f,gallery:f.gallery.filter(v=>v!==url)}))}>Remove</Button><Button size="sm" variant="ghost" disabled={i===0} onClick={()=>setForm(f=>{const g=[...f.gallery];[g[i-1],g[i]]=[g[i],g[i-1]];return {...f,gallery:g};})}>Move up</Button></div>)}</div></div>}
          <div className="sm:col-span-2">
            <Label className="text-xs text-muted-foreground">Tagline</Label>
            <Input className="mt-1 bg-card" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-xs text-muted-foreground">Description</Label>
            <Textarea className="mt-1 bg-card" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Tax rate % (inclusive)</Label>
            <Input
              type="number"
              className="mt-1 bg-card"
              value={form.taxRate}
              onChange={(e) => setForm({ ...form, taxRate: Number(e.target.value) })}
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Sort order</Label>
            <Input type="number" className="mt-1 bg-card" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })} />
          </div>

          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={e=>setForm({...form,isActive:e.target.checked})}/> Publish product</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.featured} onChange={e=>setForm({...form,featured:e.target.checked})}/> Featured product</label>
          {/* variants / packs */}
          <div className="sm:col-span-2">
            <div className="mb-1.5 flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Pack sizes, prices and costs</Label>
              <Button
                size="sm"
                variant="outline"
                className="h-7 rounded-full"
                disabled={form.packs.length>=8}
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    packs: [...f.packs, { id: crypto.randomUUID(), label: "", price: 0 }],
                  }))
                }
              >
                <Plus className="mr-1 h-3 w-3" aria-hidden />
                Add variant
              </Button>
            </div>
            <div className="space-y-2">
              {form.packs.map((pk, i) => (
                <div key={pk.id} className="rd15-variant-grid grid grid-cols-2 items-end gap-2 rounded-xl border border-border/70 bg-secondary/30 p-3 sm:grid-cols-3 lg:grid-cols-[1.25fr_1fr_1fr_1fr_1fr_auto]">
                  <div className="col-span-2 sm:col-span-1"><span className="mb-1 block text-xs font-medium">Pack size</span>
                    <Input className="h-8 bg-card" placeholder="Label" value={pk.label} onChange={(e) => setPack(i, { label: e.target.value })} aria-label="Variant label" />
                  </div>
                  <div><span className="mb-1 block text-xs font-medium">SKU (optional)</span><Input className="h-8 bg-card" placeholder="SKU" value={pk.sku ?? ""} onChange={(e) => setPack(i, { sku: e.target.value })} aria-label="SKU" /></div>
                  <div><span className="mb-1 block text-xs font-medium">Selling price (₹)</span><Input className="h-8 bg-card" type="number" step="0.01" min="0.01" placeholder="₹" value={pk.price} onChange={(e) => setPack(i, { price: Number(e.target.value) })} aria-label="Selling price" /></div>
                  <div><span className="mb-1 block text-xs font-medium">MRP (₹)</span><Input className="h-8 bg-card" type="number" step="0.01" min="1" placeholder="Optional" value={pk.mrp ?? ""} onChange={(e) => setPack(i, { mrp: e.target.value ? Number(e.target.value) : undefined })} aria-label="MRP" /></div>
                  <div><span className="mb-1 block text-xs font-medium">Pack cost (₹)</span><Input className="h-8 bg-card" inputMode="decimal" placeholder="Cost ₹" value={pk.costText??""} onChange={e=>setPack(i,{costText:e.target.value})} aria-label="Cost per pack (₹)" /></div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-destructive"
                    aria-label="Remove variant"
                    onClick={() => setForm((f) => ({ ...f, packs: f.packs.filter((_, j) => j !== i) }))}
                    disabled={form.packs.length <= 1}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                </div>
              ))}
            </div>
            <p className="mt-1.5 text-[0.68rem] text-muted-foreground">
              Allocate actual stock from your physical store in Products & Inventory → Online stock. Pack cost is private; it is not displayed to customers.
            </p>
          </div>

          {/* food label & compliance (FSSAI labelling rules) */}
          <div className="sm:col-span-2">
            <Collapsible open={foodOpen} onOpenChange={setFoodOpen} className="rounded-xl border border-border/70 bg-secondary/30">
              <CollapsibleTrigger className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-forest hover:bg-secondary/50">
                <span>
                  Food label &amp; compliance
                  <span className="ml-2 text-[0.65rem] font-normal text-muted-foreground">
                    optional · FSSAI labelling, HSN, per-product licence
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-muted-foreground transition-transform ${foodOpen ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </CollapsibleTrigger>
              <CollapsibleContent className="px-3 pb-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Label className="text-xs text-muted-foreground">Ingredients</Label>
                    <Input
                      className="mt-1 bg-card"
                      value={form.ingredients}
                      onChange={(e) => setForm({ ...form, ingredients: e.target.value })}
                      placeholder="e.g. cold-pressed groundnut oil (100%)"
                      maxLength={500}
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Allergens</Label>
                    <Input
                      className="mt-1 bg-card"
                      value={form.allergens}
                      onChange={(e) => setForm({ ...form, allergens: e.target.value })}
                      placeholder="e.g. contains mustard seed"
                      maxLength={500}
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Net quantity</Label>
                    <Input
                      className="mt-1 bg-card"
                      value={form.netQty}
                      onChange={(e) => setForm({ ...form, netQty: e.target.value })}
                      placeholder="e.g. 500 ml"
                      maxLength={500}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label className="text-xs text-muted-foreground">Storage instructions</Label>
                    <Input
                      className="mt-1 bg-card"
                      value={form.storageNote}
                      onChange={(e) => setForm({ ...form, storageNote: e.target.value })}
                      placeholder="e.g. store in a cool, dark place away from sunlight"
                      maxLength={500}
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">HSN code (GST invoice)</Label>
                    <Input
                      className="mt-1 bg-card"
                      value={form.hsnCode}
                      onChange={(e) => setForm({ ...form, hsnCode: e.target.value })}
                      placeholder="e.g. 1508"
                      maxLength={500}
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">FSSAI licence (per product)</Label>
                    <Input
                      className="mt-1 bg-card"
                      value={form.fssaiLicence}
                      onChange={(e) => setForm({ ...form, fssaiLicence: e.target.value })}
                      placeholder="brand licence lives in Settings"
                      maxLength={500}
                    />
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>
          </div>
        </div></div>

        <div className="space-y-2 border-t pt-3">{saveError&&<p role="alert" className="rounded border border-destructive/40 p-3 text-sm text-destructive">{saveError}</p>}
        <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={busy||uploading} onClick={onClose}>Cancel</Button><Button className="min-w-36 rounded-full bg-leaf-dark text-cream" disabled={busy || uploading || !form.name} onClick={save}>
          {busy ? "Saving…" : editing ? "Save product" : "Create product"}
        </Button></div></div>
      </DialogContent>
    </Dialog>
  );
}
