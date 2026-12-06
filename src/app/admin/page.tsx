"use client";

// Dhara admin — the commerce administration system (Sections 2, 3, 5).
// Staff sign in with any of the four roles; tabs render only the modules
// the role may see (mirrored server-side by requireRole in every route).
// In static export mode it explains that a server is required.
import * as React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConsoleWorkspace } from "@/components/admin/console-workspace";
import { Leaf, Store, Lock, Loader2 } from "lucide-react";
import { api } from "@/components/admin/shared";

function WorkspaceLoading(){return <div role="status" className="rounded-lg border bg-card p-6 text-sm text-muted-foreground">Loading workspace…</div>;}
const AdvancedSalesTab=dynamic(()=>import("@/components/admin/sales-advanced").then(m=>m.AdvancedSalesTab),{loading:WorkspaceLoading});
const SalesIntelligenceTab=dynamic(()=>import("@/components/admin/sales-intelligence").then(m=>m.SalesIntelligenceTab),{loading:WorkspaceLoading});
const Overview=dynamic(()=>import("@/components/admin/overview").then(m=>m.Overview),{loading:WorkspaceLoading});
const LogisticsInsightsTab=dynamic(()=>import("@/components/admin/logistics-insights").then(m=>m.LogisticsInsightsTab),{loading:WorkspaceLoading});
const OrdersTab=dynamic(()=>import("@/components/admin/orders").then(m=>m.OrdersTab),{loading:WorkspaceLoading});
const WebsitePublishingStudio=dynamic(()=>import("@/components/admin/website-publishing-studio").then(m=>m.WebsitePublishingStudio),{loading:WorkspaceLoading});
const BundlePlans=dynamic(()=>import("@/components/admin/bundle-plans").then(m=>m.BundlePlans),{loading:WorkspaceLoading});
const BulkPrices=dynamic(()=>import("@/components/admin/bulk-prices").then(m=>m.BulkPrices),{loading:WorkspaceLoading});
const CatalogueAdministration=dynamic(()=>import("@/components/admin/catalogue-administration").then(m=>m.CatalogueAdministration),{loading:WorkspaceLoading});
const ProductsTab=dynamic(()=>import("@/components/admin/products").then(m=>m.ProductsTab),{loading:WorkspaceLoading});
const InventoryIntelligence=dynamic(()=>import("@/components/admin/inventory-intelligence").then(m=>m.InventoryIntelligence),{loading:WorkspaceLoading});
const InventoryTab=dynamic(()=>import("@/components/admin/inventory").then(m=>m.InventoryTab),{loading:WorkspaceLoading});
const CrmIntelligenceTab=dynamic(()=>import("@/components/admin/crm-intelligence").then(m=>m.CrmIntelligenceTab),{loading:WorkspaceLoading});
const CustomersTab=dynamic(()=>import("@/components/admin/customers").then(m=>m.CustomersTab),{loading:WorkspaceLoading});
const ReturnsTab=dynamic(()=>import("@/components/admin/returns").then(m=>m.ReturnsTab),{loading:WorkspaceLoading});
const RefundsTab=dynamic(()=>import("@/components/admin/returns").then(m=>m.RefundsTab),{loading:WorkspaceLoading});
const FinancialManagementTab=dynamic(()=>import("@/components/admin/financial-management").then(m=>m.FinancialManagementTab),{loading:WorkspaceLoading});
const FinanceInsightsTab=dynamic(()=>import("@/components/admin/finance-insights").then(m=>m.FinanceInsightsTab),{loading:WorkspaceLoading});
const ProfitabilityTab=dynamic(()=>import("@/components/admin/profitability").then(m=>m.ProfitabilityTab),{loading:WorkspaceLoading});
const PaymentsTab=dynamic(()=>import("@/components/admin/payments").then(m=>m.PaymentsTab),{loading:WorkspaceLoading});
const MarketingIntelligenceTab=dynamic(()=>import("@/components/admin/marketing-intelligence").then(m=>m.MarketingIntelligenceTab),{loading:WorkspaceLoading});
const CampaignsTab=dynamic(()=>import("@/components/admin/campaigns").then(m=>m.CampaignsTab),{loading:WorkspaceLoading});
const PromotionRulesTab=dynamic(()=>import("@/components/admin/promotion-rules").then(m=>m.PromotionRulesTab),{loading:WorkspaceLoading});
const CouponIntelligenceTab=dynamic(()=>import("@/components/admin/coupon-intelligence").then(m=>m.CouponIntelligenceTab),{loading:WorkspaceLoading});
const CouponsTab=dynamic(()=>import("@/components/admin/coupons").then(m=>m.CouponsTab),{loading:WorkspaceLoading});
const TicketsTab=dynamic(()=>import("@/components/admin/tickets").then(m=>m.TicketsTab),{loading:WorkspaceLoading});
const ExecutiveReportTab=dynamic(()=>import("@/components/admin/executive-report").then(m=>m.ExecutiveReportTab),{loading:WorkspaceLoading});
const ReportsTab=dynamic(()=>import("@/components/admin/reports").then(m=>m.ReportsTab),{loading:WorkspaceLoading});
const StaffGovernanceTab=dynamic(()=>import("@/components/admin/staff-governance").then(m=>m.StaffGovernanceTab),{loading:WorkspaceLoading});
const StaffTab=dynamic(()=>import("@/components/admin/staff").then(m=>m.StaffTab),{loading:WorkspaceLoading});
const AuditTab=dynamic(()=>import("@/components/admin/audit").then(m=>m.AuditTab),{loading:WorkspaceLoading});
const SettingsTab=dynamic(()=>import("@/components/admin/settings").then(m=>m.SettingsTab),{loading:WorkspaceLoading});
const ReviewsTab=dynamic(()=>import("@/components/admin/reviews").then(m=>m.ReviewsTab),{loading:WorkspaceLoading});
const EmailOutboxTab=dynamic(()=>import("@/components/admin/email-outbox").then(m=>m.EmailOutboxTab),{loading:WorkspaceLoading});
const TaxDocumentsTab=dynamic(()=>import("@/components/admin/tax-documents").then(m=>m.TaxDocumentsTab),{loading:WorkspaceLoading});

type Me = {
  id: string;
  name: string;
  email: string;
  role: string;
  modules?: string[];
  manageableModules?:string[];
  requiresMfaEnrollment?: boolean;
} | null;

const STAFF_ROLES = ["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"];
const BACKEND = process.env.NEXT_PUBLIC_BACKEND === "1";

export default function AdminPage() {
  return (
    <div className="dhara-admin min-h-screen">
      <TopBar />
      <main className="mx-auto max-w-[1800px] px-3 pb-12 pt-4 sm:px-5">
        {!BACKEND ? <NeedsServer /> : <AdminShell />}
      </main>
    </div>
  );
}

function TopBar() {
  return (
    <header className="lg:sticky top-0 z-40 border-b border-[#255247] bg-[#163c36]">
      <div className="mx-auto flex max-w-[1800px] min-h-16 items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-gold/40 bg-gold/15 text-gold-light">
            <Leaf className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="font-display text-[1rem] font-semibold text-cream">Dhara Business Command Centre</p>
            <p className="text-[11px] text-[#c6d9d2]">
              Commerce intelligence & operations
            </p>
          </div>
        </div>
        <Button
          asChild
          variant="outline"
          className="rounded-md border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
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
      <h1 className="font-display text-2xl font-semibold text-forest">The back office needs the server</h1>
      <p className="text-sm leading-relaxed text-muted-foreground">
        You are viewing the static storefront build. The admin dashboard, accounts and live orders run
        when the app is deployed with its backend (dev server or any Node host) — not on the static
        GitHub Pages build.
      </p>
      <Button asChild><Link href="/demo/admin/">Open interactive business console demo</Link></Button>
    </div>
  );
}

function AdminShell() {
  const [me, setMe] = React.useState<Me>(null);
  const [checked, setChecked] = React.useState(false);

  const loadMe = React.useCallback(() => {
    api<{ user: Me; modules?: string[]; manageableModules?:string[]; requiresMfaEnrollment?: boolean }>("/api/auth/me")
      .then(({ data }) => {
        setMe(data.user ? { ...data.user, modules: data.modules ?? [],manageableModules:data.manageableModules??[], requiresMfaEnrollment: data.requiresMfaEnrollment } : null);
        setChecked(true);
      })
      .catch(() => setChecked(true));
  }, []);

  React.useEffect(() => {
    loadMe();
  }, [loadMe]);

  if (!checked) {
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Opening the ledger…
      </div>
    );
  }

  if (!me || !STAFF_ROLES.includes(me.role)) return <AdminLogin onLogin={loadMe} />;

  if (me.requiresMfaEnrollment) return <StaffEnrollment onDone={loadMe} />;

  return <BusinessWorkspace me={me} onLogout={async()=>{const res=await fetch("/api/auth/logout",{method:"POST"});if(!res.ok)throw Error("Logout failed");setMe(null);}} />;
}

function BusinessWorkspace({me,onLogout}:{me:NonNullable<Me>;onLogout:()=>Promise<void>}) {
  const [target,setTarget]=React.useState({id:"overview",status:"all",query:"",version:0});
  const navigate=(id:string,status="all",query="")=>setTarget(prev=>({id,status,query,version:prev.version+1}));
  const [initialFrom="",initialTo=""]=target.status==="period"?target.query.split(","):[];
  const modules=me.modules??[],manage=me.manageableModules??[];
  const entries=[
    {id:"overview",label:"Overview",module:"dashboard",group:"Workspace",node:<Overview onNavigate={navigate}/>},
    {id:"orders",label:"Orders",module:"orders",group:"Commerce",node:<OrdersTab canManage={manage.includes("orders")} initialStatus={target.status==="period"?"all":target.status} initialQuery={target.status==="period"?"":target.query} initialFrom={initialFrom} initialTo={initialTo}/>},
    {id:"logistics-insights",label:"Order & Logistics Command Centre",module:"orders",group:"Commerce",node:<LogisticsInsightsTab onNavigate={navigate}/>},
    {id:"fulfilment",label:"Fulfilment & dispatch",module:"orders",group:"Commerce",node:<OrdersTab fulfilment canManage={manage.includes("orders")} initialStatus={target.status} initialQuery={target.query}/>},
    {id:"products",label:"Product catalogue",module:"products",group:"Commerce",node:<ProductsTab canManage={manage.includes("products")}/>},
    ...(["SUPER_ADMIN","OPERATIONS"].includes(me.role)?[{id:"catalogue-management",label:"Categories & catalogue import",module:"products",group:"Commerce",node:<CatalogueAdministration/>}]:[]),
    ...(["SUPER_ADMIN","OPERATIONS"].includes(me.role)?[{id:"bulk-prices",label:"Bulk price revisions",module:"products",group:"Commerce",node:<BulkPrices/>}]:[]),
    ...(["SUPER_ADMIN","OPERATIONS"].includes(me.role)?[{id:"bundle-plans",label:"Bundle management",module:"products",group:"Growth",node:<BundlePlans/>}]:[]),
    {id:"inventory",label:"Inventory & batches",module:"inventory",group:"Commerce",node:<InventoryTab canManage={manage.includes("inventory")}/>},
    {id:"inventory-intelligence",label:"Inventory intelligence",module:"inventory",group:"Commerce",node:<InventoryIntelligence canManage={manage.includes("inventory")} initialFilter={target.status}/>},
    {id:"customers",label:"Customer 360 & CRM",module:"customers",group:"Customer experience",node:<CustomersTab canManage={manage.includes("customers")} onOrder={no=>navigate("orders","all",no)}/>},
    {id:"crm-intelligence",label:"Customer intelligence & retention",module:"customers",group:"Customer experience",node:<CrmIntelligenceTab onOrder={no=>navigate("orders","all",no)} onService={()=>navigate("tickets")}/>},
    {id:"returns",label:"Returns & replacements",module:"returns",group:"Customer experience",node:<ReturnsTab canManage={manage.includes("returns")} initialStatus={target.status}/>},
    {id:"tickets",label:"Support tickets",module:"support",group:"Customer experience",node:<TicketsTab canManage={manage.includes("support")} initialStatus={target.status}/>},
    {id:"reviews",label:"Reviews",module:"reviews",group:"Customer experience",node:<ReviewsTab canManage={manage.includes("reviews")}/>},
    {id:"coupons",label:"Coupons & offers",module:"coupons",group:"Growth",node:<CouponsTab canManage={manage.includes("coupons")}/>},
    ...(["SUPER_ADMIN","OPERATIONS","FINANCE"].includes(me.role)?[{id:"coupon-intelligence",label:"Coupon redemption intelligence",module:"coupons",group:"Growth",node:<CouponIntelligenceTab/>}]:[]),
    ...(["SUPER_ADMIN","OPERATIONS","FINANCE"].includes(me.role)?[{id:"promotion-rules",label:"Promotion engine",module:"coupons",group:"Growth",node:<PromotionRulesTab/>}]:[]),
    {id:"campaigns",label:"Campaigns & marketing",module:"coupons",group:"Growth",node:<CampaignsTab canManage={manage.includes("coupons")}/>},
    {id:"marketing-intelligence",label:"Marketing intelligence & SEO",module:"coupons",group:"Growth",node:<MarketingIntelligenceTab/>},
    ...(["SUPER_ADMIN","FINANCE"].includes(me.role)?[{id:"sales-intelligence",label:"Sales & customer intelligence",module:"reports",group:"Growth",node:<SalesIntelligenceTab onOrder={no=>navigate("orders","all",no)}/>}]:[]),
    ...(["SUPER_ADMIN","FINANCE"].includes(me.role)?[{id:"sales-advanced",label:"Advanced sales & retention",module:"reports",group:"Growth",node:<AdvancedSalesTab/>}]:[]),
    ...(me.role==="SUPER_ADMIN"?[{id:"executive-report",label:"Executive reporting",module:"users",group:"Workspace",node:<ExecutiveReportTab onNavigate={id=>navigate(id)}/>}]:[]),
    {id:"reports",label:"Business intelligence",module:"reports",group:"Growth",node:<ReportsTab restricted={!manage.includes("reports")} initialFrom={initialFrom} initialTo={initialTo}/>},
    ...(["SUPER_ADMIN","FINANCE"].includes(me.role)?[{id:"finance-insights",label:"Finance Command Centre",module:"payments",group:"Finance",node:<FinanceInsightsTab onNavigate={navigate}/>}]:[]),
    ...(["SUPER_ADMIN","FINANCE"].includes(me.role)?[{id:"financial-management",label:"Management finance & cashbook",module:"payments",group:"Finance",node:<FinancialManagementTab/>}]:[]),
    {id:"payments",label:"Payments & collections",module:"payments",group:"Finance",node:<PaymentsTab canManage={manage.includes("payments")} initialStatus={target.status}/>},
    ...(["SUPER_ADMIN","FINANCE"].includes(me.role)?[{id:"profitability",label:"Finance & profitability",module:"payments",group:"Finance",node:<ProfitabilityTab/>}]:[]),
    {id:"refunds",label:"Refunds",module:"refunds",group:"Finance",node:<RefundsTab canManage={manage.includes("refunds")} initialStatus={target.status}/>},
    ...(["SUPER_ADMIN","FINANCE"].includes(me.role)?[{id:"tax-docs",label:"GST documents",module:"payments",group:"Finance",node:<TaxDocumentsTab/>}]:[]),
    {id:"users",label:"Employees & access",module:"users",group:"Administration",node:<StaffTab meId={me.id}/>},
    {id:"staff-governance",label:"Employee governance & accountability",module:"users",group:"Administration",node:<StaffGovernanceTab/>},
    {id:"audit",label:"Audit history",module:"audit",group:"Administration",node:<AuditTab/>},
    ...(me.role==="SUPER_ADMIN"?[{id:"website-content",label:"Website content & banners",module:"settings",group:"Growth",node:<WebsitePublishingStudio/>}]:[]),
    {id:"settings",label:"Store settings",module:"settings",group:"Administration",node:<SettingsTab canManage={manage.includes("settings")}/>},
    ...(me.role==="SUPER_ADMIN"?[{id:"email-outbox",label:"Email delivery",module:"settings",group:"Administration",node:<EmailOutboxTab/>}]:[]),
  ].filter(e=>modules.includes(e.module)&&(!["catalogue-management","bulk-prices","bundle-plans","coupon-intelligence","promotion-rules","sales-intelligence","sales-advanced","finance-insights","financial-management","profitability","tax-docs","website-content","email-outbox","staff-governance","users"].includes(e.id)||manage.includes(e.module)));
  return <ConsoleWorkspace entries={entries.map(e=>e.id==="overview"?{...e,node:<Overview onNavigate={navigate} allowedTargets={entries.map(x=>x.id)}/>}:e)} active={target.id} version={target.version} name={me.name} role={me.role} onNavigate={navigate} onLogout={onLogout}/>;
}

/* ——— login gate ——— */

function AdminLogin({ onLogin }: { onLogin: (me: Me) => void }) {
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [challenge, setChallenge] = React.useState(false);
  const [totpCode, setTotpCode] = React.useState("");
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
        body: JSON.stringify({ email, password, ...(challenge ? { totpCode } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.requires2fa) { setChallenge(true); setBusy(false); if (!res.ok) setError(data.error ?? "Wrong code"); return; }
      if (!res.ok) {
        setError(data.error ?? "Login failed");
        setBusy(false);
        return;
      }
      if (!STAFF_ROLES.includes(data.user?.role ?? "")) {
        setError("This account does not have back-office access");
        setBusy(false);
        return;
      }
      toast.success(`Welcome, ${data.user.name}`);
      onLogin(data.user);
    } catch {
      setError("Server unreachable");
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-sm py-16">
      <div className="rounded-2xl border border-border/70 bg-card p-8 shadow-lg">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-gold/30 bg-gold/10 text-gold-dark">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold text-forest">Admin sign-in</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            The mill ledger — staff access only
          </p>
        </div>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <Label htmlFor="admin-email" className="text-xs text-muted-foreground">
              Email
            </Label>
            <Input
              id="admin-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@dharanaturals.in"
              className="mt-1.5 bg-secondary/30"
              required
            />
          </div>
          <div>
            <Label htmlFor="admin-pass" className="text-xs text-muted-foreground">
              Password
            </Label>
            <Input
              id="admin-pass"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 bg-secondary/30"
              required
            />
          </div>
          {challenge && <div><Label htmlFor="admin-totp">Authenticator code</Label><Input id="admin-totp" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={totpCode} onChange={e=>setTotpCode(e.target.value.replace(/\D/g,""))} required /></div>}
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button
            type="submit"
            disabled={busy}
            className="btn-sheen h-11 w-full rounded-full bg-primary text-[0.95rem] font-bold text-primary-foreground shadow-[0_10px_24px_-8px_rgba(46,91,60,0.55)]"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {busy ? "Opening…" : "Open the ledger"}
          </Button>
        </form>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          Staff account recovery is handled by the business owner. Customer password reset cannot reset staff accounts. <Link className="underline" href="/admin/setup">First-time owner setup</Link>
        </p>
      </div>
    </div>
  );
}

function StaffEnrollment({ onDone }: { onDone: () => void }) {
  const [secret, setSecret] = React.useState("");
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const act = async () => {
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/account/twofactor?action=" + (secret ? "enable" : "setup"), { method: "POST", headers: {"content-type":"application/json"}, body: JSON.stringify(secret ? {code} : {}) });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Setup failed"); return; }
      if (secret) onDone(); else setSecret(data.secret);
    } catch { setError("Connection failed"); } finally { setBusy(false); }
  };
  return <section className="mx-auto max-w-md space-y-4 rounded-2xl border bg-card p-6">
    <h1 className="text-xl font-semibold">Secure your staff account</h1>
    <p>Two-factor authentication is required before accessing the back office. Add the setup key to your authenticator app as a time-based account.</p>
    {secret && <><p className="break-all rounded-lg bg-secondary p-3 font-mono select-all">{secret}</p><Label htmlFor="mfa-enroll">Six-digit code</Label><Input id="mfa-enroll" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,""))} inputMode="numeric" maxLength={6}/></>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    <Button onClick={()=>void act()} disabled={busy || Boolean(secret && code.length !== 6)}>{secret ? "Verify & enable" : "Start setup"}</Button>
    <Button variant="outline" onClick={async()=>{await fetch("/api/auth/logout",{method:"POST"}); onDone();}}>Sign out</Button>
  </section>;
}
