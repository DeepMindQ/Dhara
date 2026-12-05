"use client";

// Buyer dashboard (Section 1): overview KPIs, order history with the full
// lifecycle tracker, cancel/return actions, invoices, address book,
// wishlist, refunds, support tickets, notifications and profile/security.
// Runs on the server-mode backend; the static export shows a notice.
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useAuth, BACKEND_ON } from "@/lib/auth";
import {ShipmentTracking} from "@/components/shipment-tracking";
import {OfficialLogo} from "@/components/store/logo";
import {AuthDialog} from "@/components/store/auth-dialog";
import {useUI} from "@/lib/ui";
import {asset} from "@/lib/asset";
import {StoreContact,useStoreContact} from "@/components/store/store-contact";
import {RepeatPurchase,PurchaseSuggestions} from "@/components/customer-purchase-tools";
import {returnGroups,paymentLabel} from "@/lib/customer-purchases";
import { useCart } from "@/lib/cart";
import type { Pack, Product } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Package,
  Truck,
  BadgeCheck,
  Heart,
  RotateCcw,
  IndianRupee,
  MapPin,
  LifeBuoy,
  UserRound,
  Bell,
  LogOut,
  FileText,
  Plus,
  Trash2,
  Send,
  ShieldCheck,
  KeyRound,
  CircleAlert,
  Loader2,
} from "lucide-react";

/* ——— shared helpers ——— */

const rupees = (n: number) => `₹${n.toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const dateOnly=(s:string)=>new Date(s).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",year:"numeric"});
const dateTime=(s:string)=>new Date(s).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"});

const PIPELINE = ["placed", "confirmed", "processing", "ready", "shipped", "out_for_delivery", "delivered"];
const STATUS_LABEL: Record<string, string> = {
  payment_pending: "Payment pending",
  placed: "Placed",
  confirmed: "Confirmed",
  processing: "Packing",
  ready: "Ready",
  shipped: "Shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  payment_failed: "Payment failed",
  cancelled: "Cancelled",
  delivery_failed: "Delivery failed",
  returned_to_origin: "Returned to origin",
  partially_delivered: "Partially delivered",
  returned: "Returned",
};

type Order = {
  id: string;
  orderNo: string;
  status: string;
  total: number;
  subtotal: number;
  shipping: number;
  discount: number;
  taxTotal: number;
  couponCode: string | null;
  paymentMethod: string;
  createdAt: string;
  expectedDelivery: string | null;
  trackingNumber: string | null;
  courier: string | null;
  address: string;
  city: string;
  pincode: string;
  invoiceNo: string | null;
  cancelReason: string | null;
  items: { id: string; image?:string|null; name: string; packLabel: string; qty: number; unitPrice: number; lineTotal: number; qtyCancelled:number; qtyReturned: number }[];
  payments: { id: string; method: string; status: string; gatewayPaymentId: string | null; amount: number }[];
  returnRequests: { id: string; returnNo: string; status: string; type: string }[];
  refunds: { id: string; refundNo: string; amount: number; status: string; reference: string | null }[];
  events?:{kind:string;status:string;createdAt:string}[];
  canCancel?: boolean;
  canReturn?: boolean;
};

type AddressRow = {
  id: string;
  label: string;
  name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string | null;
  pincode: string;
  isDefault: boolean;
};

type WishlistRow = { id: string; product: Product & { packs: Pack[]; isActive: boolean } };

type ReturnRow = {
  id: string;
  returnNo: string;
  type: string;
  reason: string;
  status: string;
  refundable: number;
  replacementShipment?: string|null;
  createdAt: string;
  adminNote: string | null;
  order: { orderNo: string };
  refunds: { refundNo: string; amount: number; status: string; reference: string | null }[];
};

type TicketRow = {
  ticketNo: string;
  orderNo?:string|null;
  subject: string;
  category: string;
  status: string;
  priority: string;
  createdAt: string;
  updatedAt: string;
};

type RefundEvidence={id:string;refundNo:string;amount:number;status:string;reference:string|null;processedAt:string|null;orderNo:string;orderId:string};
type PurchaseOverview={returnEligible:string[];returnWindowDays:number;refunds:RefundEvidence[];unread:number;asOf:string};
const ACCOUNT_TABS=["overview","orders","addresses","wishlist","returns","support","profile","notifications"];
const validTab=(value:string|null)=>value&&ACCOUNT_TABS.includes(value)?value:"overview";
type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: string;
};

const api = async <T,>(url: string, init?: RequestInit): Promise<{ ok: boolean; data: T }> => {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, data };
};

/* ——— status progress tracker (the order timeline) ——— */

function StatusTrack({ status }: { status: string }) {
  if(status==="payment_pending")return <p role="status" className="rounded-lg border bg-card p-3 text-sm font-medium">Payment confirmation pending. Fulfilment has not been confirmed.</p>;
  if(status==="returned")return <p className="rounded-lg border bg-card p-3 text-sm font-medium">Returned · Review return and refund records below.</p>;
  if (status === "cancelled" || status === "payment_failed") {
    return (
      <p className="rounded-lg bg-red-900/10 px-3 py-2 text-sm font-semibold text-red-800">
        {STATUS_LABEL[status]}
        {status === "cancelled" ? " — see payment and refund records for details" : " — contact support before retrying payment"}
      </p>
    );
  }
  if(["delivery_failed","returned_to_origin","partially_delivered"].includes(status))return <p className="rounded-lg border border-gold/40 p-3 text-sm font-semibold">{STATUS_LABEL[status]} — check shipment tracking or contact support.</p>;
  const idx = PIPELINE.indexOf(status);
  const terminal = idx;
  return (
    <ol className="flex items-center gap-1" aria-label="Order progress">
      {PIPELINE.map((s, i) => (
        <li key={s} aria-current={i===terminal?"step":undefined} className="flex min-w-0 flex-1 flex-col items-center gap-1">
          <div className="flex w-full items-center">
            <span
              className={`h-0.5 flex-1 ${i === 0 ? "bg-transparent" : i <= terminal ? "bg-leaf-dark" : "bg-forest/15"}`}
              aria-hidden
            />
            <span
              className={`h-3 w-3 shrink-0 rounded-full ${
                i < terminal
                  ? "bg-leaf-dark"
                  : i === terminal
                    ? "bg-leaf-dark ring-4 ring-leaf/30"
                    : "bg-forest/20"
              }`}
              aria-hidden
            />
            <span
              className={`h-0.5 flex-1 ${i === PIPELINE.length - 1 ? "bg-transparent" : i < terminal ? "bg-leaf-dark" : "bg-forest/15"}`}
              aria-hidden
            />
          </div>
          <span className={`break-words text-center text-[0.65rem] leading-tight ${i <= terminal ? "font-semibold text-forest" : "text-forest/80"}`}>
            {STATUS_LABEL[s]}
          </span>
        </li>
      ))}
    </ol>
  );
}

const badgeClass = (status: string) => {
  const base = "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold";
  if (["delivered", "returned"].includes(status)) return `${base} bg-leaf/20 text-leaf-dark`;
  if (["cancelled", "payment_failed", "delivery_failed", "returned_to_origin"].includes(status))
    return `${base} bg-red-900/10 text-red-800`;
  if (["requested", "pending", "approved"].includes(status)) return `${base} bg-gold/25 text-forest`;
  if (["completed", "success", "resolved", "active"].includes(status)) return `${base} bg-leaf/20 text-leaf-dark`;
  return `${base} bg-espresso/10 text-forest`;
};

function StatusBadge({ status }: { status: string }) {
  return <span className={badgeClass(status)}>{STATUS_LABEL[status] ?? status.replace(/_/g, " ")}</span>;
}

/* ——— the page ——— */

export default function AccountPage() {
  const router = useRouter();

  if (!BACKEND_ON) {
    return <StaticNotice />;
  }

  return (
    <React.Suspense fallback={<div className="min-h-screen bg-linen" />}>
      <AccountInner onShop={() => router.push("/#shop")} />
    </React.Suspense>
  );
}

function StaticNotice() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-linen p-6">
      <div className="max-w-md rounded-2xl border border-cream bg-background p-8 text-center shadow-sm">
        <UserRound className="mx-auto h-10 w-10 text-leaf-dark" aria-hidden />
        <h1 className="mt-3 font-display text-2xl text-forest">My account needs the server</h1>
        <p className="mt-2 text-sm text-forest/70">
          The full dashboard — orders, tracking, returns, refunds and invoices — runs on the
          server-mode backend. Use the isolated fictional demo to explore the customer experience.
        </p>
        <Button asChild className="mt-5 bg-leaf-dark text-cream"><Link href="/demo/customer/">Open My Dhara demo</Link></Button>
        <Button asChild variant="outline" className="mt-2">
          <Link href="/">Back to the storefront</Link>
        </Button>
      </div>
    </main>
  );
}

function AccountInner({ onShop }: { onShop: () => void }) {
  const { user, logout, refresh } = useAuth();
  const openAuth=useUI(s=>s.setAuthOpen);
  const contact=useStoreContact();
  const [sessionChecked,setSessionChecked]=React.useState(false);
  const sequence=React.useRef(0);
  const params = useSearchParams();
  const add = useCart((s) => s.add);
  const [tab, setTab] = React.useState(validTab(params.get("tab")));

  const [orders, setOrders] = React.useState<Order[]>([]);
  const [addresses, setAddresses] = React.useState<AddressRow[]>([]);
  const [wishlist, setWishlist] = React.useState<WishlistRow[]>([]);
  const [returns, setReturns] = React.useState<ReturnRow[]>([]);
  const [tickets, setTickets] = React.useState<TicketRow[]>([]);
  const [notifications, setNotifications] = React.useState<NotificationRow[]>([]);
  const [unread, setUnread] = React.useState(0);
  const [purchase,setPurchase]=React.useState<PurchaseOverview|null>(null);
  const [onlyUnread,setOnlyUnread]=React.useState(false);
  const [notificationPage,setNotificationPage]=React.useState(1);
  const [notificationTotal,setNotificationTotal]=React.useState(0);
  const [loaded, setLoaded] = React.useState(false);
  const [loadError,setLoadError]=React.useState(false);

  const loadAll = React.useCallback(async () => {
    const request=++sequence.current,identity=useAuth.getState().user?.email;
    if(!identity){setLoaded(true);return;}
    try{const [o, a, w, r, t, n, p] = await Promise.all([
      api<{ orders: Order[] }>("/api/orders"),
      api<{ addresses: AddressRow[] }>("/api/account/addresses"),
      api<{ items: WishlistRow[] }>("/api/account/wishlist"),
      api<{ requests: ReturnRow[] }>("/api/returns"),
      api<{ tickets: TicketRow[] }>("/api/support/tickets"),
      api<{ notifications: NotificationRow[]; unread: number; total:number }>("/api/account/notifications"),
      api<PurchaseOverview>("/api/account/purchases"),
    ]);
    if(request!==sequence.current||useAuth.getState().user?.email!==identity)return;
    if(![o,a,w,r,t,n,p].every(r=>r.ok)){setLoadError(true);return;}
    setLoadError(false);
    setOrders(o.data.orders ?? []);
    setAddresses(a.data.addresses ?? []);
    setWishlist(w.data.items ?? []);
    setReturns(r.data.requests ?? []);
    setTickets(t.data.tickets ?? []);
    setNotifications(n.data.notifications ?? []);
    setUnread(n.data.unread ?? 0);setNotificationTotal(n.data.total??0);setNotificationPage(1);setOnlyUnread(false);setPurchase(p.data);
    }catch{if(request===sequence.current)setLoadError(true);}finally{if(request===sequence.current)setLoaded(true);}
  }, []);

  React.useEffect(() => {
    let alive=true;void refresh().finally(()=>{if(alive)setSessionChecked(true);});return()=>{alive=false;sequence.current++;};
  }, [refresh]);
  React.useEffect(()=>{if(sessionChecked)void loadAll();return()=>{sequence.current++;};},[sessionChecked,user?.email,loadAll]);

  React.useEffect(() => {
    const deep = params.get("tab");
    if (deep) setTab(validTab(deep));
  }, [params]);

  async function loadNotifications(page:number,unreadOnly:boolean){try{const {ok,data}=await api<{notifications:NotificationRow[];unread:number;total:number}>("/api/account/notifications?page="+page+"&unread="+(unreadOnly?"1":"0"));if(!ok)throw Error();setNotifications(data.notifications);setUnread(data.unread);setNotificationTotal(data.total);setOnlyUnread(unreadOnly);setNotificationPage(page);}catch{toast.error("Could not refresh notifications");}}
  async function markNotifications(ids?:string[]){try{const r=await api("/api/account/notifications",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify(ids?{ids}:{all:true})});if(!r.ok)throw Error();await loadNotifications(1,onlyUnread);}catch{toast.error("Could not update notifications");}}
  if(sessionChecked&&!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-linen p-6">
        <div className="max-w-md rounded-2xl border border-cream bg-background p-8 text-center shadow-sm">
          <OfficialLogo className="mx-auto mb-4 w-44"/>
          <h1 className="font-display text-2xl text-forest">Please log in</h1>
          <p className="mt-2 text-sm text-forest/70">Sign in to access your orders, addresses and customer support.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3"><Button onClick={()=>openAuth(true)}>Log in or create account</Button>
            <Button asChild className="bg-leaf-dark text-cream">
              <Link href="/">Go to the storefront</Link>
            </Button>
          </div><AuthDialog/>
        </div>
      </main>
    );
  }

  if(!sessionChecked||!loaded)return <main className="p-8" role="status">Loading your account…</main>;
  if(loadError)return <main className="mx-auto max-w-xl p-8"><h1 className="text-xl font-semibold">Account information unavailable</h1><p className="my-3">We could not retrieve your complete account information. Please retry.</p><Button onClick={()=>void loadAll()}>Retry</Button></main>;
  /* derived KPIs */
  const live = orders;
  const inTransit = orders.filter((o) => ["shipped", "out_for_delivery", "ready", "processing", "confirmed", "placed"].includes(o.status));
  const delivered = orders.filter((o) => ["delivered", "returned"].includes(o.status));
  const activeReturns = returns.filter((r) => ["requested", "approved", "picked_up","replacement_shipped"].includes(r.status));
  const pendingRefund = [...new Map(orders.flatMap(o=>o.refunds??[]).map(r=>[r.id,r])).values()]
    .filter((f) => ["pending", "approved", "processing"].includes(f.status))
    .reduce((s, f) => s + f.amount, 0);

  const stats = [
    { label: "Total Orders", value: String(live.length), icon: Package, target:"orders" },
    { label: "Active Orders", value: String(inTransit.length), icon: Truck, target:"orders" },
    { label: "Delivered", value: String(delivered.length), icon: BadgeCheck, target:"orders" },
    { label: "Wishlist", value: String(wishlist.length), icon: Heart, target:"wishlist" },
    { label: "Active Returns", value: String(activeReturns.length), icon: RotateCcw, target:"returns" },
    { label: "Pending Refund", value: rupees(pendingRefund), icon: IndianRupee, target:"returns" },
  ];

  return (
    <div className="min-h-screen bg-linen pb-20">
      {/* top bar */}
      <header className="border-b border-cream bg-background/95 backdrop-blur">
        <div className="mx-auto flex min-w-0 max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div>
            <Link href="/" className="mb-2 inline-block"><OfficialLogo className="w-32"/></Link><p className="font-display text-2xl text-forest">My Dhara</p>
            <p className="break-all text-sm text-forest/70">
              {user ? `Namaste, ${user.name.split(" ")[0]}` : "…"} · {user?.email}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void loadAll();
                setTab("notifications");
              }}
              className="relative border-cream bg-linen"
              aria-label={`Notifications (${unread} unread)`}
            >
              <Bell className="h-4 w-4" aria-hidden />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-700 px-1 text-[0.65rem] font-bold text-white">
                  {unread}
                </span>
              )}
            </Button>
            <Button asChild size="sm" variant="outline" className="border-cream bg-linen">
              <Link href="/">Storefront</Link>
            </Button>
            <Button
              size="sm"
              className="bg-espresso text-cream hover:bg-espresso-deep"
              onClick={() => {
                logout();
                onShop();
              }}
            >
              <LogOut className="mr-1 h-4 w-4" aria-hidden />
              Log out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        {tab==="overview"&&<><section className="mb-5 rounded-2xl border bg-card p-5 text-forest sm:p-7"><p className="text-xs font-semibold uppercase tracking-[.18em] text-gold-dark">Your everyday essentials</p><h1 className="mt-2 font-display text-2xl sm:text-3xl">Welcome to My Dhara</h1><p className="mt-1 text-sm text-muted-foreground">Track deliveries, manage your orders and get help in one place.</p></section>
        {/* KPI cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {stats.map((s) => (
            <button type="button" key={s.label} aria-label={s.label+": "+s.value+" — open "+(s.target==="returns"?"returns and refunds":s.target)} onClick={()=>setTab(s.target)} className="min-w-0 rounded-xl border border-cream bg-background p-3.5 text-left shadow-sm transition-colors hover:border-leaf focus-visible:outline-2 focus-visible:outline-offset-2">
              <s.icon className="h-4 w-4 text-leaf-dark" aria-hidden />
              <p className="mt-2 break-words text-xl font-semibold tabular-nums leading-tight text-forest">{s.value}</p>
              <p className="mt-1 text-xs text-forest/70">{s.label}</p>
              <span className="mt-2 block text-xs font-medium text-leaf-dark">View {s.target==="returns"?"details":s.target} →</span>
            </button>
          ))}
        </div>

        </>}
        <Tabs value={tab} onValueChange={setTab} className={tab==="overview"?"mt-6":"mt-0"}>
          <TabsList className="flex h-auto w-full max-w-full flex-wrap justify-start gap-1 rounded-xl border border-cream bg-cream/60 p-1">
            {[
              ["overview", "Overview"],
              ["orders", `Orders (${live.length})`],
              ["addresses", "Addresses"],
              ["wishlist", `Wishlist (${wishlist.length})`],
              ["returns", "Returns & Refunds"],
              ["support", "Support"],
              ["profile", "Profile & Security"],
              ["notifications", `Notifications${unread?" ("+unread+")":""}`],
            ].map(([k, label]) => (
              <TabsTrigger key={k} value={k} className="min-h-10 min-w-0 whitespace-normal text-left data-[state=active]:bg-background data-[state=active]:font-semibold">
                {label}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* ——— Overview ——— */}
          <TabsContent value="overview" className="mt-5 space-y-6">
            {inTransit.length>0&&<section className="rounded-2xl border border-cream bg-background p-5 shadow-sm"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs uppercase tracking-wider text-leaf-dark">Latest active order</p><h2 className="mt-1 font-display text-xl text-forest">{inTransit[0].orderNo}</h2></div><StatusBadge status={inTransit[0].status}/></div><div className="my-4"><StatusTrack status={inTransit[0].status}/></div>{inTransit[0].expectedDelivery&&<p className="mb-3 text-sm text-forest/70">Estimated delivery: {new Date(inTransit[0].expectedDelivery).toLocaleDateString("en-IN",{day:"numeric",month:"long",year:"numeric"})}</p>}<ShipmentTracking courier={inTransit[0].courier} awb={inTransit[0].trackingNumber}/><Button className="mt-3" variant="outline" onClick={()=>setTab("orders")}>View all orders</Button></section>}
            <section aria-labelledby="recent-orders">
              <h2 className="font-display text-lg text-forest" id="recent-orders">
                My recent orders
              </h2>
              {live.length === 0 ? (
                <EmptyState
                  icon={Package}
                  title="No orders yet"
                  body="Your first basket of wood-pressed goodness awaits."
                  action={
                    <Button className="bg-leaf-dark text-cream" onClick={onShop}>
                      Start shopping
                    </Button>
                  }
                />
              ) : (
                <div className="mt-3 space-y-3">
                  {live.slice(0, 4).map((o) => (
                    <div key={o.id} className="rounded-xl border border-cream bg-background p-4 shadow-sm">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-semibold text-forest">
                          Order #{o.orderNo}
                          <span className="ml-2 text-sm font-normal text-forest/85">
                            {o.items.length} item{o.items.length > 1 ? "s" : ""} · {rupees(o.total)}
                          </span>
                        </p>
                        <StatusBadge status={o.status} />
                      </div>
                      <div className="mt-3">
                        <StatusTrack status={o.status} />
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-3 border-leaf/40 text-leaf-dark"
                        onClick={() => {
                          setTab("orders");
                          window.setTimeout(
                            () => window.dispatchEvent(new CustomEvent("dhara:open-order", { detail: o.id })),
                            60
                          );
                        }}
                      >
                        View details
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <PurchaseSuggestions/>
            <section aria-labelledby="quick-access">
              <h2 className="font-display text-lg text-forest" id="quick-access">
                Quick access
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  ["addresses", MapPin, "Addresses"],
                  ["wishlist", Heart, "Wishlist"],
                  ["returns", RotateCcw, "Returns"],
                  ["returns", IndianRupee, "Refunds"],
                  ["support", LifeBuoy, "Support"],
                  ["orders", FileText, "Invoices"],
                ].map(([k, Icon, label], i) => (
                  <button
                    key={`${k}-${i}`}
                    onClick={() => setTab(k as string)}
                    className="flex flex-col items-center gap-2 rounded-xl border border-cream bg-background p-4 text-sm font-semibold text-forest shadow-sm transition hover:border-leaf/50 hover:shadow"
                  >
                    <Icon className="h-5 w-5 text-leaf-dark" aria-hidden />
                    {label as string}
                  </button>
                ))}
              </div>
            </section>
          </TabsContent>

          {/* ——— Orders ——— */}
          <TabsContent value="orders" className="mt-5">
            <OrdersTab orders={orders} onChanged={loadAll} eligible={purchase?.returnEligible??[]} returnWindowDays={purchase?.returnWindowDays??0} initialOrder={params.get("order")}/>
          </TabsContent>

          {/* ——— Addresses ——— */}
          <TabsContent value="addresses" className="mt-5">
            <AddressesTab addresses={addresses} onChanged={loadAll} />
          </TabsContent>

          {/* ——— Wishlist ——— */}
          <TabsContent value="wishlist" className="mt-5">
            {wishlist.length === 0 ? (
              <EmptyState
                icon={Heart}
                title="Nothing saved yet"
                body="Tap the heart on any product to keep it here."
                action={
                  <Button className="bg-leaf-dark text-cream" onClick={onShop}>
                    Browse the shelf
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {wishlist.map((w) => (
                  <div key={w.id} className="flex gap-3 rounded-xl border border-cream bg-background p-3 shadow-sm">
                    <img src={asset(w.product.image)} alt={w.product.name} className="h-20 w-20 shrink-0 rounded-lg bg-sand object-contain" loading="lazy"/>
                    <div className="min-w-0 flex-1">
                      <Link href={"/products/"+encodeURIComponent(w.product.slug)} className="break-words font-semibold text-forest underline-offset-4 hover:underline">{w.product.name}</Link>
                      <p className="text-sm text-forest/85">
                        {w.product.packs.length?`from ${rupees(Math.min(...w.product.packs.map(p=>p.price)))}`:"No packs available"}
                      </p>
                      <div className="mt-2 flex gap-2">
                        <Button
                          size="sm"
                          className="bg-leaf-dark text-cream"
                          disabled={!w.product.isActive||!w.product.packs.some(pk=>(pk.stock??0)>0)}
                          onClick={() => {
                            const pack=w.product.packs.find(pk=>(pk.stock??0)>0);
                            if(!pack||!w.product.isActive||!add(w.product,pack)){toast.info("Pack unavailable or basket limit reached");return;}
                            toast.success(`${pack.label} added to your basket`);
                          }}
                        >
                          {w.product.isActive&&w.product.packs.some(pk=>(pk.stock??0)>0)?"Move to cart":"Unavailable"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-cream"
                          onClick={async () => {
                            try{const response=await api("/api/account/wishlist", {
                              method: "DELETE",
                              headers: { "content-type": "application/json" },
                              body: JSON.stringify({ productId: w.product.id }),
                            });
                            if(!response.ok)throw Error();setWishlist((ws) => ws.filter((x) => x.id !== w.id));
                            toast.success("Removed from wishlist");}catch{toast.error("Could not remove product. Please retry.");}
                          }}
                          aria-label={`Remove ${w.product.name} from wishlist`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* ——— Returns & refunds ——— */}
          <TabsContent value="returns" className="mt-5 space-y-4">
            <section className="space-y-3 rounded-xl border bg-background p-4"><h2 className="font-display text-lg text-forest">Refund history</h2><p className="text-xs text-muted-foreground">All recorded refunds, including cancellations and returns. A completed record is not a guarantee of the bank posting time.</p>{purchase?.refunds.length?purchase.refunds.map(f=><div key={f.id} className="rounded border p-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong>{f.refundNo} · {rupees(f.amount)}</strong><StatusBadge status={f.status}/></div><p className="mt-1 text-xs">Order {f.orderNo}{f.processedAt?" · "+new Date(f.processedAt).toLocaleDateString("en-IN"):""}{f.reference?" · Ref "+f.reference:""}</p>{f.status==="completed"&&<a className="mt-2 inline-block text-leaf-dark underline" href={`/api/orders/${encodeURIComponent(f.orderNo)}/invoice?credit=${encodeURIComponent(f.id)}`} target="_blank" rel="noreferrer">Refund receipt</a>}</div>):<p className="text-sm text-muted-foreground">No recorded refunds.</p>}</section>
            {returns.length === 0 ? (
              <EmptyState
                icon={RotateCcw}
                title="No return requests"
                body={`Eligible delivered items can be requested within ${purchase?.returnWindowDays??0} days from the Orders tab.`}
              />
            ) : (
              <div className="space-y-3">
                {returns.map((r) => (
                  <div key={r.id} className="rounded-xl border border-cream bg-background p-4 shadow-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-semibold text-forest">
                        {r.returnNo}
                        <span className="ml-2 text-sm font-normal text-forest/85">
                          {r.type === "return" ? "Return" : "Replacement"} · order {r.order.orderNo}
                        </span>
                      </p>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="mt-1 text-sm text-forest/80">
                      {r.reason}
                      {r.replacementShipment&&<ShipmentTracking courier={JSON.parse(r.replacementShipment).courier} awb={JSON.parse(r.replacementShipment).trackingNumber}/>}
                      {r.refundable > 0 && (
                        <span className="ml-2 font-semibold text-leaf-dark">
                          {r.type === "return" ? `expected refund ${rupees(r.refundable)}` : "replacement"}
                        </span>
                      )}
                    </p>
                    {r.adminNote && (
                      <p className="mt-1 rounded-lg bg-cream/60 px-2 py-1 text-sm text-forest/80">
                        Store note: {r.adminNote}
                      </p>
                    )}
                    {r.refunds.map((f) => (
                      <p key={f.refundNo} className="mt-2 text-sm text-forest/80">
                        Refund {f.refundNo} · {rupees(f.amount)} ·{" "}
                        <span className={badgeClass(f.status)}>{f.status}</span>
                        {f.reference && <span className="ml-1 text-forest/85">ref {f.reference}</span>}

                      </p>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* ——— Support ——— */}
          <TabsContent value="support" className="mt-5">
            <SupportTab tickets={tickets} orders={orders} initialOrder={params.get("supportOrder")} onChanged={loadAll} />
            {contact&&<StoreContact info={contact} compact/>}
          </TabsContent>

          {/* ——— Profile & security ——— */}
          <TabsContent value="profile" className="mt-5">
            <ProfileTab onChanged={loadAll} />
          </TabsContent>

          {/* ——— Notifications ——— */}
          <TabsContent value="notifications" className="mt-5 space-y-3">
 <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold text-forest">{unread} unread notifications</p><div className="flex flex-wrap gap-2"><Button size="sm" variant={onlyUnread?"outline":"default"} onClick={()=>void loadNotifications(1,false)}>All notifications</Button><Button size="sm" variant={onlyUnread?"default":"outline"} onClick={()=>void loadNotifications(1,true)}>Unread only</Button><Button size="sm" variant="outline" disabled={!unread} onClick={()=>void markNotifications()}>Mark all read</Button></div></div>
 {notifications.length===0?<EmptyState icon={Bell} title="All quiet" body="Order and delivery updates land here."/>:<div className="space-y-2">{notifications.map(n=><div key={n.id} className={`rounded-xl border p-3.5 shadow-sm ${n.read?"border-cream bg-background":"border-leaf/40 bg-leaf/5"}`}><div className="flex flex-wrap items-baseline justify-between gap-2"><p className="font-semibold text-forest">{n.title}</p><p className="text-xs text-forest/80">{new Date(n.createdAt).toLocaleString("en-IN")}</p></div><p className="mt-0.5 text-sm text-forest/80">{n.body}</p>{!n.read&&<Button className="mt-2" size="sm" variant="outline" onClick={()=>void markNotifications([n.id])}>Mark as read</Button>}</div>)}</div>}
 <div className="flex items-center justify-between"><p className="text-xs">{notificationTotal} matching · Page {notificationPage}</p><div className="flex gap-2"><Button size="sm" variant="outline" disabled={notificationPage===1} onClick={()=>void loadNotifications(notificationPage-1,onlyUnread)}>Previous</Button><Button size="sm" variant="outline" disabled={notificationPage*50>=notificationTotal} onClick={()=>void loadNotifications(notificationPage+1,onlyUnread)}>Next</Button></div></div>
 </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

/* ——— Orders tab with detail dialog, cancel & return flows ——— */

function OrdersTab({orders,onChanged,eligible,returnWindowDays,initialOrder}:{orders:Order[];onChanged:()=>void;eligible:string[];returnWindowDays:number;initialOrder:string|null}) {
  const [openId,setOpenId]=React.useState<string|null>(()=>orders.find(o=>o.id===initialOrder||o.orderNo===initialOrder)?.id??null);
  const [query,setQuery]=React.useState(""),[filter,setFilter]=React.useState("all"),[page,setPage]=React.useState(1);
  const matching=orders.filter(o=>(filter==="all"||filter==="documents"&&!!o.invoiceNo&&!["payment_pending","payment_failed","cancelled"].includes(o.status)||filter==="active"&&["placed","confirmed","processing","ready","shipped","out_for_delivery"].includes(o.status)||filter===o.status)&&(!query||(o.orderNo+" "+o.items.map(i=>i.name+" "+i.packLabel).join(" ")).toLowerCase().includes(query.toLowerCase())));

  React.useEffect(() => {
    const handler = (e: Event) => setOpenId((e as CustomEvent).detail as string);
    window.addEventListener("dhara:open-order", handler);
    return () => window.removeEventListener("dhara:open-order", handler);
  }, []);

  const order = orders.find((o) => o.id === openId) ?? null;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-end gap-2 rounded-xl border bg-background p-3"><label className="flex-1 text-xs">Search purchase history<Input value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}} placeholder="Order number, product or pack"/></label><label className="text-xs">Order filter<select className="mt-1 block rounded border bg-background p-2 text-sm" value={filter} onChange={e=>{setFilter(e.target.value);setPage(1);}}>{[["all","All orders"],["active","Active orders"],["delivered","Delivered"],["returned","Returned"],["payment_pending","Payment pending"],["payment_failed","Payment failed"],["cancelled","Cancelled"],["documents","Invoices available"]].map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><Button variant="outline" onClick={onChanged}>Refresh orders</Button></div>
      {matching.length === 0 ? (
        <EmptyState icon={Package} title={orders.length?"No matching orders":"No orders yet"} body={orders.length?"Try another search or filter.":"Your order history will appear here."} />
      ) : (
        <div className="space-y-2">
          {matching.slice((page-1)*20,page*20).map((o) => (
            <button
              key={o.id}
              onClick={() => setOpenId(o.id)}
              className="w-full rounded-xl border border-cream bg-background p-4 text-left shadow-sm transition hover:border-leaf/50"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-forest">
                  #{o.orderNo}
                  <span className="ml-2 text-sm font-normal text-forest/85">
                    {dateOnly(o.createdAt)} · {o.items.length} item
                    {o.items.length > 1 ? "s" : ""} · {rupees(o.total)}
                  </span>
                </p>
                <StatusBadge status={o.status} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">{o.items.filter(i=>i.image).slice(0,4).map(i=><img key={i.id} src={asset(i.image!)} alt={i.name} className="h-12 w-12 rounded-md border bg-sand object-contain" loading="lazy"/>)}</div>
              <p className="mt-1 line-clamp-2 text-sm text-forest/70">
                {o.items.map((i) => `${i.name} (${i.packLabel}) × ${i.qty}`).join(" · ")}
              </p>
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between"><p className="text-xs">{matching.length} matching orders · Page {page}</p><div className="flex gap-2"><Button variant="outline" size="sm" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button><Button variant="outline" size="sm" disabled={page*20>=matching.length} onClick={()=>setPage(p=>p+1)}>Next</Button></div></div>
      {order && <OrderDialog order={order} canReturn={eligible.includes(order.id)} returnWindowDays={returnWindowDays} onClose={() => setOpenId(null)} onChanged={onChanged} />}
    </>
  );
}

function OrderDialog({
  order,canReturn,returnWindowDays,
  onClose,
  onChanged,
}: {
  order: Order;canReturn:boolean;returnWindowDays:number;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState("");
  const [returnOpen, setReturnOpen] = React.useState(false);

  const payStatus=paymentLabel(order.payments.map(p=>p.status),order.status);
  const paid=order.payments.find(p=>["success","partially_refunded","refunded"].includes(p.status));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto rounded-2xl border-cream/60 bg-linen">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-forest">Order #{order.orderNo}</DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          <StatusTrack status={order.status} />
          {Boolean(order.events?.length)&&<details className="rounded-xl border bg-background p-3"><summary className="cursor-pointer text-sm font-semibold">Recorded order updates</summary><ol className="mt-2 space-y-1 text-xs">{order.events?.map((event,i)=><li key={i}>{STATUS_LABEL[event.status]??event.status} · {dateTime(event.createdAt)}</li>)}</ol></details>}

          {(order.trackingNumber || order.expectedDelivery) && (
            <div className="rounded-xl border border-cream bg-background p-3.5">
              <ShipmentTracking courier={order.courier} awb={order.trackingNumber}/>
              {order.expectedDelivery && !["delivered","returned","cancelled","returned_to_origin","delivery_failed"].includes(order.status) && (
                <p className="mt-1 text-sm text-forest/70">
                  Expected delivery: {dateOnly(order.expectedDelivery)}
                </p>
              )}
            </div>
          )}

          <div className="rounded-xl border border-cream bg-background p-3.5">
            <p className="text-sm font-semibold text-forest">Items</p>
            <ul className="mt-2 space-y-2">
              {order.items.map((i) => (
                <li key={i.id} className="flex justify-between gap-3 text-sm text-forest/85">
                  <span>
                    {i.name} <span className="text-forest/85">({i.packLabel})</span> × {i.qty}
                    {i.qtyReturned > 0 && (
                      <span className="ml-1 text-xs text-red-800">({i.qtyReturned} in return)</span>
                    )}
                  </span>
                  <span className="font-semibold">{rupees(i.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 space-y-1 border-t border-cream pt-2 text-sm text-forest/80">
              <Row label="Subtotal (tax incl.)" value={rupees(order.subtotal)} />
              {order.shipping > 0 && <Row label="Shipping" value={rupees(order.shipping)} />}
              {order.discount > 0 && (
                <Row
                  label={`Discount ${order.couponCode ? `(${order.couponCode})` : ""}`}
                  value={`− ${rupees(order.discount)}`}
                />
              )}
              {order.taxTotal > 0 && <Row label="of which GST" value={rupees(order.taxTotal)} muted />}
              <div className="flex justify-between pt-1 text-base font-bold text-forest">
                <span>Total</span>
                <span>{rupees(order.total)}</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-cream bg-background p-3.5 text-sm text-forest/80">
            <p className="font-semibold text-forest">Payment</p>
            <p className="mt-1">
              {order.paymentMethod === "cod"
                ? "Cash on delivery"
                : order.paymentMethod === "upi"
                  ? "UPI on delivery"
                  : paid
                    ? `Razorpay${paid.gatewayPaymentId?" · "+paid.gatewayPaymentId:""}`
                    : "Razorpay"}{" "}
              ·{" "}
              <StatusBadge status={payStatus}/>
            </p>
            <p className="mt-2 font-semibold text-forest">Delivery address</p>
            <p className="mt-1 text-forest/80">
              {order.address}, {order.city} — {order.pincode}
            </p>
          </div>

          {order.cancelReason && (
            <p className="rounded-lg bg-red-900/10 px-3 py-2 text-sm text-red-800">
              Cancelled: {order.cancelReason}
            </p>
          )}

          {/* actions */}
          <div className="flex flex-wrap gap-2"><Button asChild variant="outline" onClick={onClose}><Link href={"/account?tab=support&supportOrder="+encodeURIComponent(order.orderNo)}>Get help with this order</Link></Button>
            {order.invoiceNo && !["payment_pending","payment_failed","cancelled"].includes(order.status) && (
              <Button asChild variant="outline" className="border-leaf/40 text-leaf-dark">
                <a href={`/api/orders/${order.orderNo}/invoice`} target="_blank" rel="noreferrer">
                  <FileText className="mr-1 h-4 w-4" aria-hidden />
                  Order invoice
                </a>
              </Button>
            )}
            {(order.canCancel??(["placed", "confirmed", "processing", "payment_pending"].includes(order.status) && !paid)) && (
              <Button
                variant="outline"
                className="border-red-900/30 text-red-800"
                onClick={() => setCancelOpen(true)}
              >
                Cancel order
              </Button>
            )}
            {canReturn && (
              <Button className="bg-leaf-dark text-cream" onClick={() => setReturnOpen(true)}>
                <RotateCcw className="mr-1 h-4 w-4" aria-hidden />
                Return or replace
              </Button>
            )}
          </div>

          {["delivered","returned"].includes(order.status)&&<RepeatPurchase orderId={order.id} onAdded={onClose}/>}
          {order.status==="delivered"&&!canReturn&&<p className="text-xs text-muted-foreground">Return unavailable: a request may already be open, the {returnWindowDays}-day window may have closed, or no eligible units remain. Contact support for help.</p>}
          {["payment_pending","payment_failed"].includes(order.status)&&<p className="rounded border p-3 text-sm">Payment is not confirmed. Check the recorded status or contact support before attempting another payment.</p>}
          {order.returnRequests.length > 0 && (
            <div className="rounded-xl border border-cream bg-background p-3.5">
              <p className="text-sm font-semibold text-forest">Return requests</p>
              {order.returnRequests.map((r) => (
                <p key={r.id} className="mt-1 text-sm text-forest/80">
                  {r.returnNo} · {r.type} · <StatusBadge status={r.status} />
                </p>
              ))}
            </div>
          )}
        </div>

        {/* cancel dialog */}
        {cancelOpen && (
          <Dialog open onOpenChange={(o) => !o && setCancelOpen(false)}>
            <DialogContent className="max-w-md rounded-2xl bg-background">
              <DialogHeader>
                <DialogTitle className="text-lg text-forest">Cancel this order?</DialogTitle>
              </DialogHeader>
              <Label htmlFor="cancel-reason" className="text-sm text-forest/80">
                Reason
              </Label>
              <Textarea
                id="cancel-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Tell us why (helps us improve)"
                className="bg-linen"
              />
              <Button
                className="mt-2 bg-red-800 text-white"
                disabled={busy || cancelReason.trim().length < 3}
                onClick={async () => {
                  setBusy(true);
                  const { ok, data } = await api<{ error?: string }>(`/api/orders/${order.id}`, {
                    method: "PATCH",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ action: "cancel", reason: cancelReason }),
                  });
                  setBusy(false);
                  if (ok) {
                    toast.success("Order cancelled. No payment refund was initiated.");
                    setCancelOpen(false);
                    onClose();
                    onChanged();
                  } else {
                    toast.error(data.error ?? "Could not cancel");
                  }
                }}
              >
                {busy ? "Cancelling…" : "Yes, cancel my order"}
              </Button>
            </DialogContent>
          </Dialog>
        )}

        {/* return dialog */}
        {returnOpen && (
          <ReturnDialog
            order={order}
            onClose={() => setReturnOpen(false)}
            onDone={() => {
              setReturnOpen(false);
              onClose();
              onChanged();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className={`flex justify-between ${muted ? "text-forest/55" : ""}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

/* ——— return request dialog with items + photos ——— */

function ReturnDialog({
  order,
  onClose,
  onDone,
}: {
  order: Order;
  onClose: () => void;
  onDone: () => void;
}) {
  const [type, setType] = React.useState<"return" | "replacement">("return");
  const [reason, setReason] = React.useState("quality");
  const [comment, setComment] = React.useState("");
  const [qty, setQty] = React.useState<Record<string, number>>({});
  const eligibleItems=returnGroups(order.items);
  const [photos, setPhotos] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);

  const REASONS = [
    ["damaged", "Item arrived damaged"],
    ["wrong_item", "Wrong item delivered"],
    ["quality", "Quality not as expected"],
    ["expired", "Product expired / near expiry"],
    ["delivery_too_late", "Delivery took too long"],
    ["changed_mind", "Changed my mind"],
    ["other", "Other reason"],
  ] as const;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-lg overflow-y-auto rounded-2xl bg-background">
        <DialogHeader>
          <DialogTitle className="text-lg text-forest">Return or replacement</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(["return", "replacement"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setType(t)}
                className={`rounded-xl border p-3 text-sm font-semibold ${
                  type === t ? "border-leaf-dark bg-leaf/10 text-forest" : "border-cream bg-linen text-forest/70"
                }`}
              >
                {t === "return" ? "Return for refund" : "Replace items"}
              </button>
            ))}
          </div>

          <div>
            <Label className="text-sm text-forest/80">What went wrong?</Label>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger className="mt-1 bg-linen">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REASONS.map(([k, label]) => (
                  <SelectItem key={k} value={k}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-sm text-forest/80">Which items?</Label>
            <ul className="mt-1 space-y-1.5">
              {eligibleItems.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2 rounded-lg bg-linen px-2.5 py-1.5 text-sm">
                  <span className="min-w-0 truncate text-forest/85">
                    {i.name} ({i.packLabel})
                  </span>
                  <Select
                    value={String(qty[i.id] ?? 0)}
                    onValueChange={(v) => setQty((q) => ({ ...q, [i.id]: Number(v) }))}
                  >
                    <SelectTrigger className="h-8 w-24 bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: i.available + 1 }, (_, n) => (
                        <SelectItem key={n} value={String(n)}>
                          {n === 0 ? "keep" : `${n} to return`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <Label htmlFor="return-comment" className="text-sm text-forest/80">
              Anything more we should know?
            </Label>
            <Textarea
              id="return-comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="mt-1 bg-linen"
              placeholder="Optional"
              maxLength={500}
            />
          </div>

          <div>
            <Label className="text-sm text-forest/80">Photos (helps us fix it faster)</Label>
            <div className="mt-1 flex items-center gap-2">
              <label className="cursor-pointer rounded-lg border border-dashed border-leaf/50 bg-linen px-3 py-2 text-sm text-forest/75">
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={async (e) => {
                    const files = Array.from(e.target.files ?? []).slice(0, 3);
                    for (const f of files) {
                      const b64 = await new Promise<string>((resolve) => {
                        const r = new FileReader();
                        r.onload = () => resolve(String(r.result));
                        r.readAsDataURL(f);
                      });
                      const { ok, data } = await api<{ url?: string; error?: string }>("/api/returns", {
                        method: "PUT",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ photo: b64 }),
                      });
                      if (ok && data.url) setPhotos((ps) => [...ps, data.url!]);
                      else toast.error(data.error ?? "Photo upload failed");
                    }
                  }}
                />
                <Plus className="mr-1 inline h-4 w-4" aria-hidden />
                Add photos
              </label>
              {photos.map((p) => (
                <img key={p} src={p} alt="Return evidence" className="h-10 w-10 rounded-md object-cover" />
              ))}
            </div>
          </div>

          <Button
            className="w-full bg-leaf-dark text-cream"
            disabled={busy || !Object.values(qty).some((n) => n > 0)}
            onClick={async () => {
              setBusy(true);
              const items = eligibleItems
                .filter((i) => (qty[i.id] ?? 0) > 0)
                .map((i) => ({ name: i.name, packLabel: i.packLabel, qty: qty[i.id] }));
              const { ok, data } = await api<{ error?: string }>("/api/returns", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ orderId: order.id, type, reason, comment, items, photos }),
              });
              setBusy(false);
              if (ok) {
                toast.success("Request raised — check Returns & Refunds for updates");
                onDone();
              } else {
                toast.error(data.error ?? "Could not raise the request");
              }
            }}
          >
            {busy ? "Sending…" : "Raise request"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ——— Addresses tab ——— */

function AddressesTab({ addresses, onChanged }: { addresses: AddressRow[]; onChanged: () => void }) {
  const [open, setOpen] = React.useState(false);
  const [edit, setEdit] = React.useState<AddressRow | null>(null);
  const [form, setForm] = React.useState({
    label: "Home",
    name: "",
    phone: "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    pincode: "",
    isDefault: false,
  });
  const [busy, setBusy] = React.useState(false);

  const start = (a?: AddressRow) => {
    setEdit(a ?? null);
    setForm(
      a
        ? {
            label: a.label,
            name: a.name,
            phone: a.phone,
            line1: a.line1,
            line2: a.line2 ?? "",
            city: a.city,
            state: a.state ?? "",
            pincode: a.pincode,
            isDefault: a.isDefault,
          }
        : {
            label: "Home",
            name: "",
            phone: "",
            line1: "",
            line2: "",
            city: "",
            state: "",
            pincode: "",
            isDefault: addresses.length === 0,
          }
    );
    setOpen(true);
  };

  const save = async () => {
    setBusy(true);
    const url = edit ? `/api/account/addresses/${edit.id}` : "/api/account/addresses";
    try{const { ok, data } = await api<{ error?: string }>(url, {
      method: edit ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(form),
    });
    setBusy(false);
    if (ok) {
      toast.success(edit ? "Address updated" : "Address saved");
      setOpen(false);
      onChanged();
    } else {
      toast.error(data.error ?? "Check the address fields");
    }}catch{toast.error("Address could not be saved; please retry");}finally{setBusy(false);}
  };

  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button size="sm" className="bg-leaf-dark text-cream" onClick={() => start()}>
          <Plus className="mr-1 h-4 w-4" aria-hidden />
          Add address
        </Button>
      </div>
      {addresses.length === 0 ? (
        <EmptyState icon={MapPin} title="No addresses yet" body="Save one for one-tap checkout." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {addresses.map((a) => (
            <div key={a.id} className="rounded-xl border border-cream bg-background p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-forest">
                  {a.label}
                  {a.isDefault && (
                    <span className="ml-2 rounded-full bg-leaf/20 px-2 py-0.5 text-[0.65rem] font-bold text-leaf-dark">
                      DEFAULT
                    </span>
                  )}
                </p>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => start(a)} aria-label={`Edit ${a.label} address`}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-800"
                    aria-label={`Delete ${a.label} address`}
                    onClick={async () => {
                      if (!confirm(`Delete the ${a.label.toLowerCase()} address?`)) return;
                      try{const {ok}=await api(`/api/account/addresses/${a.id}`,{method:"DELETE"});if(!ok)throw Error();toast.success("Address deleted");onChanged();}catch{toast.error("Address could not be deleted; retry");}
                    }}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </div>
              <p className="mt-1 text-sm text-forest/85">
                {a.name} · {a.phone}
                <br />
                {a.line1}
                {a.line2 ? `, ${a.line2}` : ""}
                <br />
                {a.city}
                {a.state ? `, ${a.state}` : ""} — {a.pincode}
              </p>
            </div>
          ))}
        </div>
      )}

      {open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(false)}>
          <DialogContent className="max-w-md rounded-2xl bg-background">
            <DialogHeader>
              <DialogTitle className="text-lg text-forest">{edit ? "Edit address" : "New address"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs text-forest/70">Label</Label>
                  <Select value={form.label} onValueChange={(v) => setForm({ ...form, label: v })}>
                    <SelectTrigger className="mt-1 bg-linen">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["Home", "Office", "Other"].map((l) => (
                        <SelectItem key={l} value={l}>
                          {l}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs text-forest/70">Default</Label>
                  <button
                    disabled={!!edit?.isDefault}
                    onClick={() => setForm({ ...form, isDefault: !form.isDefault })}
                    className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm font-semibold ${
                      form.isDefault ? "border-leaf-dark bg-leaf/10 text-forest" : "border-cream bg-linen text-forest/85"
                    }`}
                    aria-pressed={form.isDefault}
                  >
                    {form.isDefault ? "Yes — default" : "No"}
                  </button>
                </div>
              </div>
              {(
                [
                  ["name", "Recipient name", "Sita Devi"],
                  ["phone", "Mobile", "98xxxxxxx0"],
                  ["line1", "House / street", "12-34-56, Main Road"],
                  ["line2", "Landmark (optional)", "Near temple"],
                  ["city", "City", "Vijayawada"],
                  ["state", "State", "Andhra Pradesh"],
                  ["pincode", "PIN code", "520001"],
                ] as const
              ).map(([k, label, ph]) => (
                <div key={k}>
                  <Label htmlFor={`addr-${k}`} className="text-xs text-forest/70">
                    {label}
                  </Label>
                  <Input
                    id={`addr-${k}`}
                    className="mt-1 bg-linen"
                    value={form[k]}
                    placeholder={ph}
                    inputMode={k === "pincode" || k === "phone" ? "numeric" : undefined}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        [k]:
                          k === "pincode" || k === "phone"
                            ? e.target.value.replace(/\D/g, "").slice(0, k === "pincode" ? 6 : 10)
                            : e.target.value,
                      })
                    }
                  />
                </div>
              ))}
              <Button className="w-full bg-leaf-dark text-cream" disabled={busy} onClick={save}>
                {busy ? "Saving…" : "Save address"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

/* ——— Support tab ——— */

function SupportTab({ tickets,orders,initialOrder,onChanged }: { tickets: TicketRow[];orders:Order[];initialOrder:string|null; onChanged: () => void }) {
  const initial=orders.find(o=>o.orderNo===initialOrder)?.orderNo??"";
  const [open, setOpen] = React.useState(Boolean(initial));
  const [orderNo,setOrderNo]=React.useState(initial),[search,setSearch]=React.useState(""),[status,setStatus]=React.useState("all"),[failure,setFailure]=React.useState("");
  const matching=tickets.filter(t=>(status==="all"||t.status===status)&&[t.ticketNo,t.subject,t.orderNo??""].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  const [thread, setThread] = React.useState<string | null>(null);
  const [subject, setSubject] = React.useState("");
  const [category, setCategory] = React.useState("order");
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  return (
    <>
      <div className="mb-4 rounded-xl border bg-card p-4"><h2 className="font-display text-xl font-semibold text-forest">Customer support</h2><p className="mt-1 text-sm text-muted-foreground">Follow your requests and send a message to our team.</p><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{[["Open",tickets.filter(t=>t.status==="open").length],["In progress",tickets.filter(t=>t.status==="in_progress").length],["Resolved / closed",tickets.filter(t=>["resolved","closed"].includes(t.status)).length]].map(([label,n])=><div key={label} className="rounded-lg border p-3"><p className="text-xl font-semibold tabular-nums">{n}</p><p className="text-xs text-muted-foreground">{label}</p></div>)}</div><div className="mt-3 flex flex-wrap items-end gap-2"><label className="min-w-0 flex-1 text-xs">Search tickets<Input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Ticket, subject or order"/></label><label className="text-xs">Ticket status<select value={status} onChange={e=>setStatus(e.target.value)} className="block rounded border bg-background p-2 text-sm">{["all","open","in_progress","resolved","closed"].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select></label><Button variant="outline" onClick={onChanged}>Refresh tickets</Button></div></div>
      <div className="mb-3 flex justify-end">
        <Button size="sm" className="bg-leaf-dark text-cream" onClick={() => {setFailure("");setOpen(true);}}>
          <LifeBuoy className="mr-1 h-4 w-4" aria-hidden />
          New ticket
        </Button>
      </div>

      {matching.length === 0 ? (
        <EmptyState icon={LifeBuoy} title={tickets.length?"No matching tickets":"No tickets"} body="Choose New ticket to send an enquiry." />
      ) : (
        <div className="space-y-2">
          {matching.map((t) => (
            <button
              key={t.ticketNo}
              onClick={() => setThread(t.ticketNo)}
              className="w-full rounded-xl border border-cream bg-background p-4 text-left shadow-sm transition hover:border-leaf/50"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-forest">
                  {t.ticketNo} · {t.subject}
                </p>
                <span className={badgeClass(t.status)}>{t.status.replace(/_/g, " ")}</span>
              </div>
              <p className="mt-1 text-sm text-forest/85">
                {t.category} · {t.priority} priority {t.orderNo?" · "+t.orderNo:""} · updated {dateOnly(t.updatedAt)}
              </p>
            </button>
          ))}
        </div>
      )}

      {thread && <TicketThread ticketNo={thread} onClose={() => setThread(null)} onChanged={onChanged} />}

      {open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(false)}>
          <DialogContent className="max-w-md rounded-2xl bg-background">
            <DialogHeader>
              <DialogTitle className="text-lg text-forest">Raise a support ticket</DialogTitle>
            </DialogHeader>
            <div className="space-y-2.5">
              <div>
                <Label className="text-xs text-forest/70">Topic</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="mt-1 bg-linen">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["order", "payment", "delivery", "return", "product", "other"].map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <label className="grid gap-1 text-xs">Related order (optional)<select value={orderNo} onChange={e=>setOrderNo(e.target.value)} className="min-w-0 rounded border bg-linen p-2 text-sm"><option value="">General enquiry</option>{orders.map(o=><option key={o.id} value={o.orderNo}>{o.orderNo}</option>)}</select></label>
              <div>
                <Label htmlFor="t-subject" className="text-xs text-forest/70">
                  Subject
                </Label>
                <Input
                  id="t-subject" maxLength={120}
                  className="mt-1 bg-linen"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Where is my order?"
                />
              </div>
              <div>
                <Label htmlFor="t-message" className="text-xs text-forest/70">
                  Message
                </Label>
                <Textarea
                  id="t-message" maxLength={2000}
                  className="mt-1 bg-linen"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us what happened…"
                />
              </div>
              <Button
                className="w-full bg-leaf-dark text-cream"
                disabled={busy || subject.trim().length < 5 || message.trim().length < 10}
                onClick={async () => {
                  setBusy(true);
                  setFailure("");try{const { ok, data } = await api<{ error?: string }>("/api/support/tickets", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ subject, category, message,orderNo }),
                  });
                  setBusy(false);
                  if (ok) {
                    toast.success("Support ticket submitted");
                    setOpen(false);
                    setSubject("");
                    setMessage("");
                    onChanged();
                  } else {
                    setFailure(data.error??"Could not raise the ticket");
                  }}catch{setFailure("Connection interrupted. Check your tickets before submitting again.");}finally{setBusy(false);}
                }}
              >
                {busy ? "Sending…" : "Submit ticket"}
              </Button>{failure&&<p role="alert" className="text-sm text-destructive">{failure}</p>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

function TicketThread({
  ticketNo,
  onClose,
  onChanged,
}: {
  ticketNo: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  type Ticket = TicketRow & {
    orderNo: string | null;
    messages: { id: string; sender: string; authorName: string; body: string; createdAt: string }[];
  };
  const [ticket, setTicket] = React.useState<Ticket | null>(null);
  const [reply, setReply] = React.useState("");
  const [threadError,setThreadError]=React.useState("");
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    try{const {ok,data}=await api<{ ticket: Ticket }>(`/api/support/tickets?ticket=${encodeURIComponent(ticketNo)}`);if(!ok)throw Error();setTicket(data.ticket);setThreadError("");}catch{setThreadError("Conversation unavailable. Refresh to retry.");}
  }, [ticketNo]);

  React.useEffect(() => {
    void load();
  }, [load]);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-lg overflow-y-auto rounded-2xl bg-background">
        <DialogHeader>
          <DialogTitle className="text-lg text-forest">{ticket?.subject ?? ticketNo}</DialogTitle>
        </DialogHeader>
        {ticket ? (
          <div className="space-y-3">
            <p className="text-sm text-forest/85">
              {ticket.ticketNo} · {ticket.category}
              {ticket.orderNo ? ` · order ${ticket.orderNo}` : ""} ·{" "}
              <span className={badgeClass(ticket.status)}>{ticket.status.replace(/_/g, " ")}</span>
            </p>
            <div className="space-y-2">
              {ticket.messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl p-3 text-sm ${
                    m.sender === "admin" ? "bg-leaf/10 text-forest" : "bg-linen text-forest/85"
                  }`}
                >
                  <p className="text-xs font-semibold text-forest/70">
                    {m.sender==="admin"?"Dhara support":m.authorName} · {dateTime(m.createdAt)}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words">{m.body}</p>
                </div>
              ))}
            </div>
            {!["resolved", "closed"].includes(ticket.status) ? (
              <div className="flex gap-2">
                <Input
                  className="bg-linen"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Reply…"
                  maxLength={2000} aria-label="Reply to ticket"
                />
                <Button
                  className="bg-leaf-dark text-cream"
                  disabled={busy || !reply.trim()}
                  onClick={async () => {
                    setBusy(true);
                    try{const result=await api<{error?:string}>(`/api/support/tickets?ticket=${encodeURIComponent(ticketNo)}`, {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ message: reply }),
                    });
                    if(!result.ok){setThreadError(result.data.error??"Message not sent");return;}setReply("");await load();onChanged();}catch{setThreadError("Message delivery uncertain. Refresh the conversation before retrying.");}finally{setBusy(false);}
                  }}
                  aria-label="Send reply"
                >
                  <Send className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            ) : (
              <p className="rounded-lg bg-cream/60 px-3 py-2 text-sm text-forest/70">
                This ticket is {ticket.status}. Create a new request if you need more help.
              </p>
            )}
          </div>
        ) : (
          threadError?null:<Loader2 className="mx-auto h-5 w-5 animate-spin text-leaf-dark" aria-label="Loading" />
        )}{threadError&&<p role="alert" className="text-sm text-destructive">{threadError}</p>}<Button variant="outline" onClick={()=>void load()}>Refresh conversation</Button>
      </DialogContent>
    </Dialog>
  );
}

/* ——— Profile & security tab ——— */

function MarketingPreferences(){
 const [consent,setConsent]=React.useState<boolean|null>(null),[busy,setBusy]=React.useState(false),[error,setError]=React.useState(false);
 React.useEffect(()=>{let alive=true;void api<{marketingOptIn:boolean}>("/api/account/preferences").then(({ok,data})=>{if(alive){if(ok)setConsent(data.marketingOptIn);else setError(true);}}).catch(()=>{if(alive)setError(true);});return()=>{alive=false};},[]);
 async function change(value:boolean){setBusy(true);try{const {ok,data}=await api<{marketingOptIn:boolean;error?:string}>("/api/account/preferences",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({marketingOptIn:value})});if(!ok)throw Error(data.error??"Preference update failed");setConsent(data.marketingOptIn);toast.success(value?"Marketing preference saved":"Marketing consent withdrawn");}catch(e){toast.error((e as Error).message);}finally{setBusy(false);}}
 return <section className="rounded-xl border border-cream bg-background p-4"><h3 className="font-display text-lg text-forest">Communication preferences</h3><p className="mt-2 text-sm text-muted-foreground">Optional promotional emails about Dhara products and offers. Order, security and support messages are separate. No marketing messages are sent by this preference screen.</p>{error?<p className="mt-2 text-sm">Preferences unavailable.</p>:consent===null?<p className="mt-2 text-sm">Loading preference…</p>:<div className="mt-3 flex flex-wrap items-center gap-3"><span className="text-sm font-semibold">{consent?"Opted in":"Not subscribed"}</span><Button size="sm" variant={consent?"outline":"default"} disabled={busy} onClick={()=>void change(!consent)}>{consent?"Withdraw consent":"Opt in to offers by email"}</Button></div>}</section>;
}
function ProfileTab({ onChanged }: { onChanged: () => void }) {
  const { user, changePassword } = useAuth();
  const [name, setName] = React.useState(user?.name ?? "");
  const [phone, setPhone] = React.useState(user?.phone ?? "");
  const [cur, setCur] = React.useState("");
  const [next, setNext] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [deleteReason, setDeleteReason] = React.useState("");

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-cream bg-background p-4 shadow-sm">
        <p className="flex items-center gap-2 font-display text-lg text-forest">
          <UserRound className="h-5 w-5 text-leaf-dark" aria-hidden /> Profile
        </p>
        <div className="mt-3 space-y-2.5">
          <div>
            <Label htmlFor="p-name" className="text-xs text-forest/70">
              Name
            </Label>
            <Input id="p-name" className="mt-1 bg-linen" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="p-phone" className="text-xs text-forest/70">
              Mobile
            </Label>
            <Input
              id="p-phone"
              className="mt-1 bg-linen"
              value={phone}
              inputMode="numeric"
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
            />
          </div>
          <div>
            <Label className="text-xs text-forest/70">Email (login)</Label>
            <Input className="mt-1 bg-cream/40" value={user?.email ?? ""} disabled />
          </div>
          <Button
            className="bg-leaf-dark text-cream"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const { ok, data } = await api<{ error?: string }>("/api/account/profile", {
                method: "PATCH",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ name, phone }),
              });
              setBusy(false);
              if (ok) {
                toast.success("Profile saved");
                onChanged();
              } else toast.error(data.error ?? "Could not save");
            }}
          >
            Save profile
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        <MarketingPreferences/>
        <div className="rounded-xl border border-cream bg-background p-4 shadow-sm">
          <p className="flex items-center gap-2 font-display text-lg text-forest">
            <KeyRound className="h-5 w-5 text-leaf-dark" aria-hidden /> Change password
          </p>
          <div className="mt-3 space-y-2.5">
            <Input
              type="password"
              className="bg-linen"
              placeholder="Current password"
              value={cur}
              onChange={(e) => setCur(e.target.value)}
              aria-label="Current password"
            />
            <Input
              type="password"
              className="bg-linen"
              placeholder="New password (min 6)"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              aria-label="New password"
            />
            <Button
              className="bg-leaf-dark text-cream"
              disabled={busy || cur.length < 1 || next.length < 6}
              onClick={async () => {
                setBusy(true);
                const res = await changePassword(cur, next);
                setBusy(false);
                if (res.ok) {
                  toast.success("Password updated");
                  setCur("");
                  setNext("");
                } else toast.error(res.error ?? "Could not change password");
              }}
            >
              Update password
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-cream bg-background p-4 shadow-sm">
          <p className="flex items-center gap-2 font-display text-lg text-forest">
            <ShieldCheck className="h-5 w-5 text-leaf-dark" aria-hidden /> Account security
          </p>
          <ul className="mt-2 space-y-1.5 text-sm text-forest/80">
            <li className="flex items-center gap-2">
              <BadgeCheck className="h-4 w-4 text-leaf-dark" aria-hidden />
              Session secured with httpOnly cookies (30 days)
            </li>
            <li className="flex items-center gap-2">
              <CircleAlert className="h-4 w-4 text-gold" aria-hidden />
              Log out of this device from the top bar whenever needed
            </li>
          </ul>
          <div className="mt-3 border-t border-cream pt-3">
            <p className="text-sm font-semibold text-red-800">Delete account</p>
            <p className="mt-1 text-xs text-forest/70">
              Requests account deletion for review, subject to required records and unresolved transactions.
            </p>
            <Textarea
              className="mt-2 bg-linen"
              placeholder="Why are you leaving? (required)"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              aria-label="Deletion reason"
            />
            <Button
              variant="outline"
              size="sm"
              className="mt-2 border-red-900/30 text-red-800"
              disabled={deleteReason.trim().length < 5}
              onClick={async () => {
                if (!confirm("Request account deletion?")) return;
                const { ok } = await api("/api/account/profile?action=delete-request", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ reason: deleteReason }),
                });
                if (ok) toast.info("Deletion request recorded for review");
              }}
            >
              Request deletion
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ——— empty states (Section 8) ——— */

function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-cream bg-background/60 p-10 text-center">
      <Icon className="mx-auto h-8 w-8 text-forest/35" aria-hidden />
      <p className="mt-2 font-display text-lg text-forest/80">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-forest/85">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
