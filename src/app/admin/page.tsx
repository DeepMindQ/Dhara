"use client";

// Dhara admin — the commerce administration system (Sections 2, 3, 5).
// Staff sign in with any of the four roles; tabs render only the modules
// the role may see (mirrored server-side by requireRole in every route).
// In static export mode it explains that a server is required.
import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Leaf, Store, LogOut, Lock, Loader2 } from "lucide-react";
import { Overview } from "@/components/admin/overview";
import { OrdersTab } from "@/components/admin/orders";
import { ProductsTab } from "@/components/admin/products";
import { InventoryTab } from "@/components/admin/inventory";
import { CustomersTab } from "@/components/admin/customers";
import { ReturnsTab, RefundsTab } from "@/components/admin/returns";
import { PaymentsTab } from "@/components/admin/payments";
import { CouponsTab } from "@/components/admin/coupons";
import { TicketsTab } from "@/components/admin/tickets";
import { ReportsTab } from "@/components/admin/reports";
import { StaffTab } from "@/components/admin/staff";
import { AuditTab } from "@/components/admin/audit";
import { SettingsTab } from "@/components/admin/settings";
import { ReviewsTab } from "@/components/admin/reviews";
import { EmailOutboxTab } from "@/components/admin/email-outbox";
import {TaxDocumentsTab} from "@/components/admin/tax-documents";
import { api } from "@/components/admin/shared";

type Me = {
  id: string;
  name: string;
  email: string;
  role: string;
  modules?: string[];
  requiresMfaEnrollment?: boolean;
} | null;

const STAFF_ROLES = ["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"];
const BACKEND = process.env.NEXT_PUBLIC_BACKEND === "1";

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
            <p className="font-display text-[1rem] font-semibold text-cream">Dhara back office</p>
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
      <h1 className="font-display text-2xl font-semibold text-forest">The back office needs the server</h1>
      <p className="text-sm leading-relaxed text-muted-foreground">
        You are viewing the static storefront build. The admin dashboard, accounts and live orders run
        when the app is deployed with its backend (dev server or any Node host) — not on the static
        GitHub Pages build.
      </p>
    </div>
  );
}

function AdminShell() {
  const [me, setMe] = React.useState<Me>(null);
  const [checked, setChecked] = React.useState(false);

  const loadMe = React.useCallback(() => {
    api<{ user: Me; modules?: string[]; requiresMfaEnrollment?: boolean }>("/api/auth/me")
      .then(({ data }) => {
        setMe(data.user ? { ...data.user, modules: data.modules ?? [], requiresMfaEnrollment: data.requiresMfaEnrollment } : null);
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

  const modules = me.modules ?? [];
  const can = (m: string) => modules.includes(m);

  const TABS: [string, string, string, React.ReactNode][] = [
    ["overview", "Overview", "dashboard", <Overview key="ov" />],
    ["orders", "Orders", "orders", <OrdersTab key="or" />],
    ["products", "Products", "products", <ProductsTab key="pr" />],
    ["inventory", "Inventory · Batches", "inventory", <InventoryTab key="inv" />],
    ["customers", "Customers", "customers", <CustomersTab key="cu" />],
    ["returns", "Returns", "returns", <ReturnsTab key="re" />],
    ["refunds", "Refunds", "refunds", <RefundsTab key="rf" />],
    ["payments", "Payments", "payments", <PaymentsTab key="pa" />],
    ...(["SUPER_ADMIN","FINANCE"].includes(me.role)?[["tax-docs","GST Documents","payments",<TaxDocumentsTab key="td"/>] as [string,string,string,React.ReactNode]]:[]),
    ["coupons", "Coupons", "coupons", <CouponsTab key="co" />],
    ["reviews", "Reviews", "reviews", <ReviewsTab key="rv" />],
    ["tickets", "Support", "support", <TicketsTab key="ti" />],
    ["reports", "Reports", "reports", <ReportsTab key="rp" />],
    ["users", "Staff & Roles", "users", <StaffTab key="us" meId={me.id} />],
    ["audit", "Audit log", "audit", <AuditTab key="au" />],
    ["settings", "Settings", "settings", <SettingsTab key="se" />],
    ...(me.role==="SUPER_ADMIN"?[["email-outbox","Email Delivery","settings",<EmailOutboxTab key="eo"/>] as [string,string,string,React.ReactNode]]:[]),
  ];

  const visible = TABS.filter(([, , module]) => can(module));

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-forest">
            Good day, {me.name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Signed in as <strong>{me.role}</strong> · {visible.length - 1} management modules
            {STAFF_ROLES.indexOf(me.role) > 0 ? " available to your role" : ""}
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
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 rounded-2xl bg-secondary/70 p-1 sm:w-auto">
          {visible.map(([value, label]) => (
            <TabsTrigger
              key={value}
              value={value}
              className="rounded-full data-[state=active]:bg-card data-[state=active]:text-forest"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {visible.map(([value, , , node]) => (
          <TabsContent key={value} value={value} className="mt-6">
            {node}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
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
          Staff account recovery is handled by the business owner. Customer password reset cannot reset staff accounts.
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
