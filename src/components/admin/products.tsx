"use client";

// Product management (Section 2): list with search, full editor dialog
// (variants with SKU/MRP/stock/pricing, tax, category, visibility),
// create, activate/deactivate and delete (auto-deactivates when history).
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Pencil, Plus, Trash2, Eye, EyeOff } from "lucide-react";
import { Toolbar, Pager, EmptyRow, Loading, api, rupees } from "./shared";

type Pack = {
  id: string;
  label: string;
  sub?: string;
  price: number;
  perUnit?: string;
  sku?: string;
  mrp?: number;
  stock?: number;
};

type AdminProduct = {
  id: string;
  slug: string;
  name: string;
  tagline?: string | null;
  description?: string | null;
  category: string;
  material?: string | null;
  source?: string | null;
  image: string;
  unit: string;
  featured: boolean;
  isActive: boolean;
  taxRate: number;
  sortOrder: number;
  packs: Pack[];
};

export function ProductsTab() {
  const [rows, setRows] = React.useState<AdminProduct[]>([]);
  const [total, setTotal] = React.useState(0);
  const [q, setQ] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [edit, setEdit] = React.useState<AdminProduct | null>(null);
  const [creating, setCreating] = React.useState(false);
  const pageSize = 50;

  const load = React.useCallback(async () => {
    setLoading(true);
    const { data } = await api<{ products: AdminProduct[]; total: number }>(
      `/api/admin/products?q=${encodeURIComponent(q)}&page=${page}&pageSize=${pageSize}`
    );
    setRows(data.products ?? []);
    setTotal(data.total ?? 0);
    setLoading(false);
  }, [q, page]);

  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), q ? 300 : 0);
    return () => window.clearTimeout(t);
  }, [load, q]);

  return (
    <div className="space-y-3">
      <Toolbar
        q={q}
        setQ={setQ}
        placeholder="Search products…"
        extra={
          <Button size="sm" className="rounded-full bg-leaf-dark text-cream" onClick={() => setCreating(true)}>
            <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />
            New product
          </Button>
        }
      />

      {loading ? (
        <Loading />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-border/70 bg-card shadow-sm">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Variants (SKU · stock)</th>
                  <th className="px-4 py-2.5 text-right">Tax</th>
                  <th className="px-4 py-2.5">State</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <EmptyRow colSpan={6} text="No products match." />
                ) : (
                  rows.map((p) => (
                    <tr key={p.id} className="border-b border-border/40 last:border-0">
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-forest">{p.name}</p>
                        <p className="text-xs text-muted-foreground">{p.slug}</p>
                      </td>
                      <td className="px-4 py-2.5 text-forest/80">{p.category}</td>
                      <td className="px-4 py-2.5">
                        <span className="text-xs text-forest/80">
                          {p.packs
                            .map((pk) => `${pk.label} · ${pk.sku ?? "—"} · ${typeof pk.stock === "number" ? pk.stock : "—"}`)
                            .join(" | ")}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-forest/80">{p.taxRate}%</td>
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
                        <div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Edit ${p.name}`} onClick={() => setEdit(p)}>
                            <Pencil className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            aria-label={p.isActive ? `Hide ${p.name}` : `Show ${p.name}`}
                            onClick={async () => {
                              const { ok, data } = await api<{ error?: string }>(`/api/admin/products/${p.id}`, {
                                method: "PATCH",
                                headers: { "content-type": "application/json" },
                                body: JSON.stringify({ isActive: !p.isActive }),
                              });
                              if (ok) {
                                toast.success(p.isActive ? "Product hidden from the storefront" : "Product live again");
                                void load();
                              } else toast.error(data.error ?? "Failed");
                            }}
                          >
                            {p.isActive ? <EyeOff className="h-3.5 w-3.5" aria-hidden /> : <Eye className="h-3.5 w-3.5" aria-hidden />}
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-destructive"
                            aria-label={`Delete ${p.name}`}
                            onClick={async () => {
                              if (!window.confirm(`Delete ${p.name}? Products with order history get hidden instead.`)) return;
                              const { ok, data } = await api<{ error?: string; deactivated?: boolean }>(
                                `/api/admin/products/${p.id}`,
                                { method: "DELETE" }
                              );
                              if (ok) {
                                toast.success(data.deactivated ? "Has order history — deactivated instead" : "Product deleted");
                                void load();
                              } else toast.error(data.error ?? "Failed");
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                        </div>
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

      {(edit || creating) && (
        <ProductEditor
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
  product,
  onClose,
  onSaved,
}: {
  product: AdminProduct | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = React.useState({
    name: product?.name ?? "",
    slug: product?.slug ?? "",
    tagline: product?.tagline ?? "",
    description: product?.description ?? "",
    category: product?.category ?? "Oils",
    material: product?.material ?? "",
    source: product?.source ?? "",
    image: product?.image ?? "/products/groundnut-oil.png",
    unit: product?.unit ?? "L",
    featured: product?.featured ?? false,
    taxRate: product?.taxRate ?? 5,
    sortOrder: product?.sortOrder ?? 50,
    packs: (product?.packs ?? [{ id: "1l", label: "1 Litre", sub: "1 L", price: 400 }]) as Pack[],
  });
  const [busy, setBusy] = React.useState(false);
  const editing = Boolean(product);

  const setPack = (idx: number, patch: Partial<Pack>) =>
    setForm((f) => ({
      ...f,
      packs: f.packs.map((pk, i) => (i === idx ? { ...pk, ...patch } : pk)),
    }));

  const save = async () => {
    setBusy(true);
    const url = editing ? `/api/admin/products/${product!.id}` : "/api/admin/products";
    const { ok, data } = await api<{ error?: string }>(url, {
      method: editing ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...form,
        slug: form.slug || undefined,
        packs: form.packs.map((p) => ({
          ...p,
          price: Number(p.price),
          mrp: p.mrp ? Number(p.mrp) : undefined,
          stock: p.stock === undefined || p.stock === ("" as unknown) ? undefined : Number(p.stock),
        })),
      }),
    });
    setBusy(false);
    if (ok) {
      toast.success(editing ? "Product saved — storefront updated" : "Product created");
      onSaved();
    } else {
      toast.error(data.error ?? "Could not save the product");
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto rounded-2xl bg-background">
        <DialogHeader>
          <DialogTitle className="font-display text-xl text-forest">
            {editing ? `Edit — ${product!.name}` : "New product"}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-xs text-muted-foreground">Name</Label>
            <Input className="mt-1 bg-card" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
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
            <Input className="mt-1 bg-card" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Image path</Label>
            <Input className="mt-1 bg-card" value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} />
          </div>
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

          {/* variants / packs */}
          <div className="sm:col-span-2">
            <div className="mb-1.5 flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">
                Variants (SKU · price · MRP · stock)
              </Label>
              <Button
                size="sm"
                variant="outline"
                className="h-7 rounded-full"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    packs: [...f.packs, { id: `v${f.packs.length + 1}`, label: "", price: 0, stock: 0 }],
                  }))
                }
              >
                <Plus className="mr-1 h-3 w-3" aria-hidden />
                Add variant
              </Button>
            </div>
            <div className="space-y-2">
              {form.packs.map((pk, i) => (
                <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-border/70 bg-secondary/30 p-2.5 sm:grid-cols-6">
                  <div className="col-span-2 sm:col-span-1">
                    <Input className="h-8 bg-card" placeholder="Label" value={pk.label} onChange={(e) => setPack(i, { label: e.target.value })} aria-label="Variant label" />
                  </div>
                  <Input className="h-8 bg-card" placeholder="SKU" value={pk.sku ?? ""} onChange={(e) => setPack(i, { sku: e.target.value })} aria-label="SKU" />
                  <Input className="h-8 bg-card" type="number" placeholder="₹" value={pk.price} onChange={(e) => setPack(i, { price: Number(e.target.value) })} aria-label="Selling price" />
                  <Input className="h-8 bg-card" type="number" placeholder="MRP" value={pk.mrp ?? ""} onChange={(e) => setPack(i, { mrp: e.target.value ? Number(e.target.value) : undefined })} aria-label="MRP" />
                  <Input className="h-8 bg-card" type="number" placeholder="Stock" value={pk.stock ?? ""} onChange={(e) => setPack(i, { stock: e.target.value === "" ? undefined : Number(e.target.value) })} aria-label="Stock" />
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
              Stock ≤ 5 raises low-stock alerts on the dashboard; leave stock blank for make-to-order items.
            </p>
          </div>
        </div>

        <Button className="w-full rounded-full bg-leaf-dark text-cream" disabled={busy || !form.name} onClick={save}>
          {busy ? "Saving…" : editing ? "Save product" : "Create product"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
