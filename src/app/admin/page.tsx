"use client";

// Dhara admin — the back office. Login-gated (role ADMIN), runs on the
// server-mode backend: live orders, catalog editor, review moderation.
// In static export mode it explains that a server is required.
import * as React from "react";
import { toast } from "sonner";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Package,
  ShoppingBasket,
  Users,
  Star,
  Search,
  LogOut,
  Lock,
  Leaf,
  Store,
  ChevronDown,
  ChevronRight,
  Pencil,
  EyeOff,
  Eye,
  Trash2,
  BadgeCheck,
  Loader2,
  IndianRupee,
} from "lucide-react";

/* ——— types ——— */

type Me = { id: string; name: string; email: string; role: string } | null;

type AdminOrder = {
  id: string;
  orderNo: string;
  customerName: string;
  phone: string;
  email?: string | null;
  address: string;
  city: string;
  pincode: string;
  notes?: string | null;
  paymentMethod: string;
  couponCode?: string | null;
  subtotal: number;
  shipping: number;
  discount: number;
  total: number;
  status: string;
  createdAt: string;
  items: {
    id: string;
    name: string;
    packLabel: string;
    unitPrice: number;
    qty: number;
    lineTotal: number;
  }[];
};

type AdminProduct = {
  id: string;
  slug: string;
  name: string;
  tagline?: string | null;
  category: string;
  featured: boolean;
  sortOrder: number;
  packs: string; // JSON
  image: string;
};

type AdminReview = {
  id: string;
  author: string;
  city?: string | null;
  rating: number;
  title: string;
  body: string;
  verified: boolean;
  approved: boolean;
  createdAt: string;
  product: { name: string; slug: string };
};

type Stats = {
  kpis: {
    totalOrders: number;
    revenue: number;
    customers: number;
    products: number;
    reviews: number;
    pending: number;
  };
  byStatus: Record<string, number>;
  recent: {
    id: string;
    orderNo: string;
    customerName: string;
    city: string;
    total: number;
    status: string;
    itemCount: number;
    createdAt: string;
  }[];
};

const STATUSES = ["placed", "packed", "shipped", "delivered", "cancelled"] as const;

const statusTint: Record<string, string> = {
  placed: "bg-gold/15 text-gold-dark border-gold/40",
  packed: "bg-sky-teal/15 text-sky-teal border-sky-teal/40",
  shipped: "bg-leaf/15 text-leaf-dark border-leaf/40",
  delivered: "bg-primary/15 text-primary border-primary/30",
  cancelled: "bg-destructive/10 text-destructive border-destructive/30",
};

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

const fmtDate = (s: string) =>
  new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const BACKEND = process.env.NEXT_PUBLIC_BACKEND === "1";

/* ——— page ——— */

export default function AdminPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar />
      <main className="mx-auto max-w-7xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
        {!BACKEND ? <NeedsServer /> : <AdminShell />}
      </main>
    </div>
  );
}

function TopBar() {
  return (
    <header className="border-b border-border bg-espresso-deep wood-grain">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-gold/40 bg-gold/15 text-gold-light">
            <Leaf className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="font-display text-[1rem] font-semibold text-cream">
              Dhara back office
            </p>
            <p className="font-cinzel text-[0.58rem] font-bold uppercase tracking-[0.3em] text-gold-light/80">
              The mill ledger
            </p>
          </div>
        </div>
        <Button
          asChild
          variant="outline"
          className="rounded-full border-gold/40 bg-transparent text-gold-light hover:bg-gold/10 hover:text-gold-light"
        >
          <Link href="/">
            <Store className="mr-1.5 h-4 w-4" aria-hidden="true" />
            View storefront
          </Link>
        </Button>
      </div>
    </header>
  );
}

function NeedsServer() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-24 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-gold/30 bg-gold/10 text-gold-dark">
        <Lock className="h-7 w-7" aria-hidden="true" />
      </span>
      <h1 className="font-display text-2xl font-semibold text-forest">
        The back office needs the server
      </h1>
      <p className="text-sm leading-relaxed text-muted-foreground">
        You are viewing the static storefront build. The admin dashboard,
        accounts and live orders run when the app is deployed with its
        backend (dev server or any Node host) — not on the static GitHub
        Pages build.
      </p>
    </div>
  );
}

function AdminShell() {
  const [me, setMe] = React.useState<Me>(null);
  const [checked, setChecked] = React.useState(false);

  React.useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((d) => {
        setMe(d.user ?? null);
        setChecked(true);
      })
      .catch(() => setChecked(true));
  }, []);

  if (!checked) {
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Opening the ledger…
      </div>
    );
  }

  if (!me || me.role !== "ADMIN") return <AdminLogin onLogin={setMe} />;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-forest">
            Good day, {me.name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Orders placed on the storefront land here instantly.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={async () => {
            await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
            setMe(null);
          }}
          className="rounded-full border-border text-muted-foreground hover:bg-secondary/60"
        >
          <LogOut className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Sign out
        </Button>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="w-full rounded-full bg-secondary/70 p-1 sm:w-auto">
          <TabsTrigger value="overview" className="flex-1 rounded-full data-[state=active]:bg-card sm:flex-none sm:px-6">
            Overview
          </TabsTrigger>
          <TabsTrigger value="orders" className="flex-1 rounded-full data-[state=active]:bg-card sm:flex-none sm:px-6">
            Orders
          </TabsTrigger>
          <TabsTrigger value="products" className="flex-1 rounded-full data-[state=active]:bg-card sm:flex-none sm:px-6">
            Products
          </TabsTrigger>
          <TabsTrigger value="reviews" className="flex-1 rounded-full data-[state=active]:bg-card sm:flex-none sm:px-6">
            Reviews
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-6">
          <Overview />
        </TabsContent>
        <TabsContent value="orders" className="mt-6">
          <OrdersTab />
        </TabsContent>
        <TabsContent value="products" className="mt-6">
          <ProductsTab />
        </TabsContent>
        <TabsContent value="reviews" className="mt-6">
          <ReviewsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ——— login gate ——— */

function AdminLogin({ onLogin }: { onLogin: (me: Me) => void }) {
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Login failed");
        setBusy(false);
        return;
      }
      if (data.user?.role !== "ADMIN") {
        setError("This account does not have admin access");
        setBusy(false);
        return;
      }
      onLogin(data.user);
    } catch {
      setError("Server unreachable");
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-6 py-16">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-leaf/40 bg-accent text-leaf-dark">
        <Lock className="h-7 w-7" aria-hidden="true" />
      </span>
      <div className="text-center">
        <h1 className="font-display text-2xl font-semibold text-forest">Admin sign-in</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Staff only — the keys to the mill ledger.
        </p>
      </div>
      <form onSubmit={submit} className="w-full space-y-3 rounded-3xl border border-border bg-card p-6 shadow-[0_18px_40px_-24px_rgba(59,44,24,0.35)]">
        <div className="space-y-1.5">
          <Label htmlFor="admin-email">Email</Label>
          <Input
            id="admin-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 rounded-xl"
            placeholder="admin@dharanaturals.in"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="admin-pass">Password</Label>
          <Input
            id="admin-pass"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 rounded-xl"
          />
        </div>
        {error && <p className="text-[0.74rem] font-semibold text-destructive">{error}</p>}
        <Button
          type="submit"
          disabled={busy}
          className="btn-sheen h-11 w-full rounded-full bg-primary font-bold text-primary-foreground shadow-[0_10px_24px_-8px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.22)]"
        >
          {busy ? "Unlocking…" : "Open the ledger"}
        </Button>
        <p className="text-center text-[0.66rem] text-muted-foreground">
          Seeded credentials live in your .env (ADMIN_EMAIL / ADMIN_PASSWORD) —
          change them before going live.
        </p>
      </form>
    </div>
  );
}

/* ——— overview ——— */

function Overview() {
  const [stats, setStats] = React.useState<Stats | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetch("/api/admin/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setStats(d);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading)
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Counting the jars…
      </div>
    );
  if (!stats) return <p className="py-10 text-center text-sm text-muted-foreground">Could not load stats.</p>;

  const k = stats.kpis;
  const cards = [
    { icon: IndianRupee, label: "Revenue (excl. cancelled)", value: inr(k.revenue), tint: "bg-primary/10 text-primary" },
    { icon: ShoppingBasket, label: "Orders", value: String(k.totalOrders), tint: "bg-gold/15 text-gold-dark" },
    { icon: Users, label: "Customer accounts", value: String(k.customers), tint: "bg-sky-teal/10 text-sky-teal" },
    { icon: Package, label: "Awaiting dispatch", value: String(k.pending), tint: "bg-coral/10 text-coral" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-border bg-card p-5 shadow-[0_8px_24px_-18px_rgba(59,44,24,0.4)]">
            <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${c.tint}`}>
              <c.icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-3 font-display text-2xl font-semibold text-forest">{c.value}</p>
            <p className="mt-0.5 text-[0.72rem] font-semibold uppercase tracking-wide text-muted-foreground">{c.label}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <div className="rounded-2xl border border-border bg-card p-5">
          <h3 className="font-display text-[1rem] font-semibold text-forest">Pipeline</h3>
          <ul className="mt-3 space-y-2">
            {STATUSES.filter((s) => stats.byStatus[s] !== undefined || s === "placed").map((s) => (
              <li key={s} className="flex items-center justify-between text-sm">
                <Badge className={`${statusTint[s]} border font-semibold capitalize`}>{s}</Badge>
                <span className="font-display text-base font-semibold text-forest">
                  {stats.byStatus[s] ?? 0}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="border-b border-border/70 px-5 py-3">
            <h3 className="font-display text-[1rem] font-semibold text-forest">Latest orders</h3>
          </div>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border/70 text-[0.68rem] uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-2 font-semibold">Order</th>
                <th className="px-3 py-2 font-semibold">Customer</th>
                <th className="px-3 py-2 font-semibold">Total</th>
                <th className="px-5 py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {stats.recent.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-muted-foreground">
                    No orders yet — they appear here the moment a basket is checked out.
                  </td>
                </tr>
              )}
              {stats.recent.map((o) => (
                <tr key={o.id} className="border-b border-border/40 last:border-0">
                  <td className="px-5 py-2.5 font-mono text-[0.72rem] font-semibold text-leaf-dark">{o.orderNo}</td>
                  <td className="px-3 py-2.5">
                    <span className="block text-[0.8rem] font-semibold text-foreground">{o.customerName}</span>
                    <span className="block text-[0.68rem] text-muted-foreground">{o.city} · {fmtDate(o.createdAt)}</span>
                  </td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums text-forest">{inr(o.total)}</td>
                  <td className="px-5 py-2.5">
                    <Badge className={`${statusTint[o.status] ?? ""} border capitalize`}>{o.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ——— orders ——— */

function OrdersTab() {
  const [orders, setOrders] = React.useState<AdminOrder[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [status, setStatus] = React.useState<string>("all");
  const [q, setQ] = React.useState("");
  const [expanded, setExpanded] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    const params = new URLSearchParams();
    if (status !== "all") params.set("status", status);
    if (q.trim()) params.set("q", q.trim());
    setLoading(true);
    fetch(`/api/admin/orders?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : { orders: [] }))
      .then((d) => {
        setOrders(d.orders ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [status, q]);

  React.useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const setOrderStatus = async (id: string, next: string) => {
    const res = await fetch(`/api/admin/orders/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (!res.ok) {
      toast.error("Could not update the order");
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status: next } : o)));
    toast.success(`Order marked ${next}`);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search order no, name, phone or city…"
            className="h-11 rounded-full pl-10"
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-11 w-full rounded-full sm:w-44">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Fetching orders…
          </div>
        ) : orders.length === 0 ? (
          <p className="py-14 text-center text-sm text-muted-foreground">No orders match.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border/70 text-[0.68rem] uppercase tracking-wide text-muted-foreground">
                <th className="w-8 px-3 py-2" />
                <th className="px-3 py-2 font-semibold">Order</th>
                <th className="px-3 py-2 font-semibold">Customer</th>
                <th className="px-3 py-2 font-semibold">Items</th>
                <th className="px-3 py-2 font-semibold">Total</th>
                <th className="px-3 py-2 font-semibold">Placed</th>
                <th className="px-3 py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <React.Fragment key={o.id}>
                  <tr className="border-b border-border/40 transition-colors hover:bg-secondary/30">
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => setExpanded(expanded === o.id ? null : o.id)}
                        aria-label={expanded === o.id ? "Collapse" : "Expand"}
                        className="rounded-md p-1 text-muted-foreground hover:text-foreground"
                      >
                        {expanded === o.id ? (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[0.72rem] font-semibold text-leaf-dark">{o.orderNo}</td>
                    <td className="px-3 py-2.5">
                      <span className="block text-[0.8rem] font-semibold text-foreground">{o.customerName}</span>
                      <span className="block text-[0.68rem] text-muted-foreground">{o.city} · {o.phone}</span>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground tabular-nums">
                      {o.items.reduce((n, i) => n + i.qty, 0)}
                    </td>
                    <td className="px-3 py-2.5 font-semibold tabular-nums text-forest">{inr(o.total)}</td>
                    <td className="px-3 py-2.5 text-[0.72rem] text-muted-foreground">{fmtDate(o.createdAt)}</td>
                    <td className="px-3 py-2.5">
                      <Select value={o.status} onValueChange={(v) => setOrderStatus(o.id, v)}>
                        <SelectTrigger className="h-8 w-32 rounded-full text-[0.72rem] capitalize">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUSES.map((s) => (
                            <SelectItem key={s} value={s} className="capitalize">
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </td>
                  </tr>
                  {expanded === o.id && (
                    <tr className="border-b border-border/40 bg-secondary/25">
                      <td colSpan={7} className="px-6 py-4">
                        <div className="grid gap-4 md:grid-cols-2">
                          <div>
                            <p className="text-[0.68rem] font-bold uppercase tracking-wide text-leaf-dark">Basket</p>
                            <ul className="mt-2 space-y-1.5">
                              {o.items.map((i) => (
                                <li key={i.id} className="flex justify-between gap-4 text-[0.78rem]">
                                  <span className="text-foreground">
                                    {i.name} <span className="text-muted-foreground">· {i.packLabel} × {i.qty}</span>
                                  </span>
                                  <span className="tabular-nums text-muted-foreground">{inr(i.lineTotal)}</span>
                                </li>
                              ))}
                            </ul>
                            <div className="mt-3 space-y-1 border-t border-border/70 pt-2 text-[0.74rem]">
                              <p className="flex justify-between text-muted-foreground">
                                <span>Subtotal</span><span className="tabular-nums">{inr(o.subtotal)}</span>
                              </p>
                              <p className="flex justify-between text-muted-foreground">
                                <span>Shipping</span><span className="tabular-nums">{inr(o.shipping)}</span>
                              </p>
                              {o.discount > 0 && (
                                <p className="flex justify-between text-gold-dark">
                                  <span>Discount {o.couponCode ? `(${o.couponCode})` : ""}</span>
                                  <span className="tabular-nums">-{inr(o.discount)}</span>
                                </p>
                              )}
                              <p className="flex justify-between font-semibold text-forest">
                                <span>Total ({o.paymentMethod.toUpperCase()})</span>
                                <span className="tabular-nums">{inr(o.total)}</span>
                              </p>
                            </div>
                          </div>
                          <div className="text-[0.78rem] leading-relaxed text-muted-foreground">
                            <p className="text-[0.68rem] font-bold uppercase tracking-wide text-leaf-dark">Delivery</p>
                            <p className="mt-2 text-foreground">{o.customerName}</p>
                                            <p>{o.address}</p>
                            <p>{o.city} — {o.pincode}</p>
                                            <p className="mt-1">📞 {o.phone}{o.email ? ` · ${o.email}` : ""}</p>
                                            {o.notes && <p className="mt-2 rounded-lg bg-gold/10 p-2 text-[0.72rem] text-gold-dark">Note: {o.notes}</p>}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* ——— products ——— */

function ProductsTab() {
  const [products, setProducts] = React.useState<AdminProduct[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [editing, setEditing] = React.useState<AdminProduct | null>(null);

  const load = React.useCallback(() => {
    setLoading(true);
    fetch("/api/admin/products")
      .then((r) => (r.ok ? r.json() : { products: [] }))
      .then((d) => {
        setProducts(d.products ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  React.useEffect(() => load(), [load]);

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Fetching catalog…
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border/70 text-[0.68rem] uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-2 font-semibold">Product</th>
                <th className="px-3 py-2 font-semibold">Category</th>
                <th className="px-3 py-2 font-semibold">Packs</th>
                <th className="px-3 py-2 font-semibold">Featured</th>
                <th className="px-3 py-2 font-semibold">Order</th>
                <th className="px-5 py-2 font-semibold" />
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const packs = JSON.parse(p.packs) as { label: string; price: number }[];
                return (
                  <tr key={p.id} className="border-b border-border/40 transition-colors hover:bg-secondary/30">
                    <td className="px-5 py-2.5">
                      <span className="block text-[0.8rem] font-semibold text-foreground">{p.name}</span>
                      <span className="block text-[0.68rem] text-muted-foreground">{p.tagline}</span>
                    </td>
                    <td className="px-3 py-2.5 capitalize text-muted-foreground">{p.category}</td>
                    <td className="px-3 py-2.5 text-[0.72rem] text-muted-foreground">
                      {packs.map((pk) => `${pk.label} ${inr(pk.price)}`).join(" · ")}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge
                        variant="outline"
                        className={p.featured ? "border-gold/40 bg-gold/15 text-gold-dark" : "border-border text-muted-foreground"}
                      >
                        {p.featured ? "Featured" : "—"}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-muted-foreground">{p.sortOrder}</td>
                    <td className="px-5 py-2.5 text-right">
                      <Button
                        variant="ghost"
                        onClick={() => setEditing(p)}
                        className="h-8 rounded-full px-3 text-[0.72rem] font-semibold text-leaf-dark hover:bg-leaf/10"
                      >
                        <Pencil className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <p className="text-[0.7rem] text-muted-foreground">
        Edits go live on the storefront immediately (server mode) — the catalog
        is read from the database on every page load.
      </p>

      <ProductEditor
        product={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          load();
        }}
      />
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
  const [name, setName] = React.useState("");
  const [tagline, setTagline] = React.useState("");
  const [featured, setFeatured] = React.useState(false);
  const [sortOrder, setSortOrder] = React.useState(0);
  const [packsText, setPacksText] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!product) return;
    setName(product.name);
    setTagline(product.tagline ?? "");
    setFeatured(product.featured);
    setSortOrder(product.sortOrder);
    setPacksText(
      JSON.stringify(JSON.parse(product.packs), null, 2)
    );
    setError("");
  }, [product]);

  if (!product) return null;

  const save = async () => {
    let packs: unknown;
    try {
      packs = JSON.parse(packsText);
    } catch {
      setError("Packs must be valid JSON");
      return;
    }
    if (!Array.isArray(packs) || packs.length === 0) {
      setError("Packs must be a non-empty JSON array");
      return;
    }
    setBusy(true);
    const res = await fetch(`/api/admin/products/${product.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: name.trim() || product.name,
        tagline: tagline.trim(),
        featured,
        sortOrder,
        packs,
      }),
    });
    setBusy(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? "Could not save");
      return;
    }
    toast.success(`${name.trim()} saved — live on the storefront`);
    onSaved();
  };

  return (
    <Dialog open={!!product} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl text-forest">
            Edit {product.name}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label>Tagline</Label>
              <Input value={tagline} onChange={(e) => setTagline(e.target.value)} className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label>Shelf order</Label>
              <Input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="rounded-xl"
              />
            </div>
            <div className="flex items-center gap-2 pt-6">
              <input
                id="featured"
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="h-4 w-4 accent-[#2e5b3c]"
              />
              <Label htmlFor="featured">Featured on the shelf</Label>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Packs (JSON — id, label, sub, price, perUnit)</Label>
            <Textarea
              rows={8}
              value={packsText}
              onChange={(e) => setPacksText(e.target.value)}
              className="rounded-xl font-mono text-[0.72rem]"
              spellCheck={false}
            />
          </div>
          {error && <p className="text-[0.74rem] font-semibold text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose} className="rounded-full">
              Cancel
            </Button>
            <Button
              onClick={save}
              disabled={busy}
              className="btn-sheen rounded-full bg-primary px-6 font-bold text-primary-foreground"
            >
              {busy ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ——— reviews ——— */

function ReviewsTab() {
  const [reviews, setReviews] = React.useState<AdminReview[]>([]);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(() => {
    setLoading(true);
    fetch("/api/admin/reviews")
      .then((r) => (r.ok ? r.json() : { reviews: [] }))
      .then((d) => {
        setReviews(d.reviews ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  React.useEffect(() => load(), [load]);

  const patch = async (id: string, body: Record<string, unknown>) => {
    const res = await fetch(`/api/admin/reviews/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      toast.error("Could not update the review");
      return;
    }
    load();
  };

  const remove = async (id: string) => {
    const res = await fetch(`/api/admin/reviews/${id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Could not delete the review");
      return;
    }
    toast.success("Review deleted");
    load();
  };

  if (loading)
    return (
      <div className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Fetching reviews…
      </div>
    );

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {reviews.length === 0 && (
        <p className="py-14 text-center text-sm text-muted-foreground md:col-span-2">No reviews yet.</p>
      )}
      {reviews.map((r) => (
        <div
          key={r.id}
          className={`rounded-2xl border bg-card p-5 ${
            r.approved ? "border-border" : "border-destructive/30 opacity-80"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Star
                    key={i}
                    className={i <= r.rating ? "h-3.5 w-3.5 fill-gold text-gold" : "h-3.5 w-3.5 text-gold/40"}
                    aria-hidden="true"
                  />
                ))}
              </span>
              <span className="text-[0.8rem] font-semibold text-foreground">{r.title}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {r.verified && (
                <Badge className="gap-0.5 border border-leaf/40 bg-accent px-1.5 text-[0.6rem] font-bold text-leaf-dark">
                  <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                  verified
                </Badge>
              )}
              <Badge
                variant="outline"
                className={
                  r.approved
                    ? "border-leaf/40 bg-leaf/10 text-leaf-dark"
                    : "border-destructive/30 bg-destructive/10 text-destructive"
                }
              >
                {r.approved ? "live" : "hidden"}
              </Badge>
            </div>
          </div>
          <p className="mt-2 text-[0.78rem] leading-relaxed text-muted-foreground">{r.body}</p>
          <p className="mt-2 text-[0.68rem] text-muted-foreground">
            {r.author}{r.city ? ` · ${r.city}` : ""} on {r.product.name} · {fmtDate(r.createdAt)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => patch(r.id, { approved: !r.approved })}
              className="h-8 rounded-full text-[0.72rem]"
            >
              {r.approved ? (
                <>
                  <EyeOff className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  Hide
                </>
              ) : (
                <>
                  <Eye className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  Publish
                </>
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => patch(r.id, { verified: !r.verified, approved: true })}
              className="h-8 rounded-full text-[0.72rem]"
            >
              <BadgeCheck className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              {r.verified ? "Un-verify" : "Verify"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => remove(r.id)}
              className="h-8 rounded-full border-destructive/30 text-destructive hover:bg-destructive/10 text-[0.72rem]"
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Delete
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
