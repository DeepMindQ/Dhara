"use client";

// System settings (Section 2): company information, GSTIN, shipping and
// business policies (six policy documents + minimum shelf-life guard).
// Staff security (TOTP two-factor) and the transactional email templates
// (Super Admin) live here too. GSTIN presence switches invoices to full
// tax invoices.
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Copy, Save, ShieldCheck } from "lucide-react";
import { Loading, api, useConfirm } from "./shared";
import {IntegrationStatus} from "./integration-status";

const STAFF_ROLES = ["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"];

type Settings = {
  analyticsEnabled:boolean;
  analyticsMeasurementId:string;
  searchTitle:string;
  searchDescription:string;
  googleVerification:string;
  bingVerification:string;
  merchantFeedApproved: boolean;
  companyName: string;
  companyAddress: string;
  storeHours:string;
  companyPhone: string;
  companyEmail: string;
  dispatchAddress: string;
  dispatchPhone: string;
  gstin: string;
  cin: string;
  fssai: string;
  freeShippingThreshold: number;
  shippingFee: number;
  codEnabled: boolean;
  deliveryPinPrefixes: string;
  deliverySlaDays: number;
  returnWindowDays: number;
  minShelfLifeDays: number;
  supportEmail: string;
  whatsappNumber: string;
  policies: {
    privacy: string;
    terms: string;
    shipping: string;
    cancellation: string;
    refund: string;
    returns: string;
  };
};

const POLICY_FIELDS = [
  ["privacy", "Privacy policy"],
  ["terms", "Terms of use"],
  ["shipping", "Shipping policy"],
  ["cancellation", "Cancellation policy"],
  ["refund", "Refund policy"],
  ["returns", "Returns policy"],
] as const;

type TwoFAStatus = { enabled: boolean; available: boolean };

type SetupSecret = { secret: string; otpauth: string; note?: string };

type EmailTemplateRow = {
  key: string;
  name: string;
  subject: string;
  body: string;
  active: boolean;
};

/** Stored settings may predate the six-policy shape — fill any gaps. */
function normalize(s: Settings | null | undefined): Settings | null {
  if (!s) return null;
  return {
    ...s,
    merchantFeedApproved:s.merchantFeedApproved??false,
    analyticsEnabled:s.analyticsEnabled??false,analyticsMeasurementId:s.analyticsMeasurementId??"",
    searchTitle:s.searchTitle??"",searchDescription:s.searchDescription??"",googleVerification:s.googleVerification??"",bingVerification:s.bingVerification??"",
    minShelfLifeDays: s.minShelfLifeDays ?? 14,
    deliveryPinPrefixes: s.deliveryPinPrefixes ?? "",
    policies: {
      privacy: s.policies?.privacy ?? "",
      terms: s.policies?.terms ?? "",
      shipping: s.policies?.shipping ?? "",
      cancellation: s.policies?.cancellation ?? "",
      refund: s.policies?.refund ?? "",
      returns: s.policies?.returns ?? "",
    },
  };
}

export function SettingsTab({canManage=true}:{canManage?:boolean}={}) {
  const [form, setForm] = React.useState<Settings | null>(null);
  const baseline = React.useRef<Settings | null>(null);
  const [busy, setBusy] = React.useState(false);
  const saving = React.useRef(false);
  const [saveError, setSaveError] = React.useState("");
  const [role, setRole] = React.useState("");
  const [twoFA, setTwoFA] = React.useState<TwoFAStatus | null>(null);
  const [setup, setSetup] = React.useState<SetupSecret | null>(null);
  const [code, setCode] = React.useState("");
  const [twofaBusy, setTwofaBusy] = React.useState(false);
  const [templates, setTemplates] = React.useState<EmailTemplateRow[]>([]);
  const confirm = useConfirm();

  React.useEffect(() => {
    void (async () => {
      const [settingsRes, meRes] = await Promise.all([
        api<{ settings: Settings }>("/api/admin/settings"),
        api<{ user: { role: string } | null }>("/api/auth/me"),
      ]);
      baseline.current=normalize(settingsRes.data.settings);
      setForm(baseline.current);
      const r = meRes.data.user?.role ?? "";
      setRole(r);
      if (STAFF_ROLES.includes(r)) {
        const { data } = await api<TwoFAStatus>("/api/account/twofactor");
        setTwoFA({ enabled: Boolean(data.enabled), available: Boolean(data.available) });
      }
      if (r === "SUPER_ADMIN") {
        const { data } = await api<{ templates: EmailTemplateRow[] }>("/api/admin/email-templates");
        setTemplates(data.templates ?? []);
      }
    })();
  }, []);

  if (!form) return <Loading />;

  const save = async () => {
    if(!canManage || saving.current)return;
    saving.current=true;
    setSaveError("");
    setBusy(true);
    try {
    const previous=baseline.current;
    if(!previous) {setSaveError("Reload settings before saving.");return;}
    const patch: Record<string,unknown>={};
    for(const key of Object.keys(form) as (keyof Settings)[]) {
      if(key==="policies") {const policies=Object.fromEntries(POLICY_FIELDS.filter(([k])=>form.policies[k]!==previous.policies[k]).map(([k])=>[k,form.policies[k]]));if(Object.keys(policies).length)patch.policies=policies;}
      else if(form[key]!==previous[key])patch[key]=form[key];
    }
    if(!Object.keys(patch).length){toast.info("No settings changes to save");return;}
    const { ok, data } = await api<{ error?: string; settings?: Settings }>("/api/admin/settings", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({...patch,expected:previous}),
    });
    if (ok && data.settings) {baseline.current=normalize(data.settings);setForm(baseline.current);toast.success("Settings saved — invoices and checkout use them immediately");}
    else setSaveError(data.error ?? "Could not save");
    } catch { setSaveError("Network error. Check whether settings were saved before retrying."); }
    finally { saving.current=false; setBusy(false); }
  };

  const field = (
    label: string,
    key: keyof Settings,
    props: { type?: string; hint?: string } = {}
  ) => (
    <div>
      <Label htmlFor={`store-setting-${key}`} className="text-xs text-muted-foreground">{label}</Label>
      <Input id={`store-setting-${key}`} disabled={!canManage || busy}
        className="mt-1 bg-card"
        type={props.type ?? "text"}
        value={String(form[key] ?? "")}
        onChange={(e) =>
          setForm({
            ...form,
            [key]: props.type === "number" ? Number(e.target.value) : e.target.value,
          })
        }
      />
      {props.hint && <p className="mt-0.5 text-[0.65rem] text-muted-foreground">{props.hint}</p>}
    </div>
  );

  /* ——— two-factor (TOTP) ——— */

  const startSetup = async () => {
    setTwofaBusy(true);
    const { ok, data } = await api<SetupSecret & { error?: string }>(
      "/api/account/twofactor?action=setup",
      { method: "POST" }
    );
    setTwofaBusy(false);
    if (ok && data.secret) setSetup({ secret: data.secret, otpauth: data.otpauth, note: data.note });
    else toast.error(data.error ?? "Could not start 2FA setup");
  };

  const confirmEnable = async () => {
    setTwofaBusy(true);
    const { ok, data } = await api<{ error?: string; ok?: boolean; enabled?: boolean }>(
      "/api/account/twofactor?action=enable",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      }
    );
    setTwofaBusy(false);
    if (ok) {
      toast.success("Two-factor enabled — future sign-ins ask for a code");
      setTwoFA((s) => (s ? { ...s, enabled: true } : s));
      setSetup(null);
      setCode("");
    } else toast.error(data.error ?? "Could not enable 2FA");
  };

  const doDisable = async () => {
    setTwofaBusy(true);
    const { ok, data } = await api<{ error?: string; ok?: boolean; enabled?: boolean }>(
      "/api/account/twofactor?action=disable",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      }
    );
    setTwofaBusy(false);
    if (ok) {
      toast.success("Two-factor disabled");
      setTwoFA((s) => (s ? { ...s, enabled: false } : s));
      setCode("");
    } else toast.error(data.error ?? "Could not disable 2FA");
  };

  const copySecret = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied to the clipboard");
    } catch {
      toast.error("Copy failed — select the text manually");
    }
  };

  const totpInput = (
    id: string,
    label: string,
    onEnter: () => void,
    enterLabel: string
  ) => (
    <div className="flex items-end gap-2">
      <div className="flex-1">
        <Label htmlFor={id} className="text-xs text-muted-foreground">
          {label}
        </Label>
        <Input
          id={id}
          className="mt-1 bg-card font-mono tracking-[0.35em]"
          inputMode="numeric"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          placeholder="123456"
        />
      </div>
      <Button size="sm" className="rounded-full bg-leaf-dark text-cream" disabled={twofaBusy || code.length !== 6} onClick={onEnter}>
        {twofaBusy ? "Working…" : enterLabel}
      </Button>
    </div>
  );

  return (
    <div className="space-y-4">
      {!canManage&&<p className="rounded border bg-card p-2 text-sm text-muted-foreground" role="status">Read-only access — contact an authorised employee to make changes.</p>}
      <fieldset disabled={!canManage || busy} className="min-w-0 space-y-4">
      <div className="grid gap-3 rounded-xl border border-border/70 bg-card p-4 shadow-sm sm:grid-cols-2">
        <p className="sm:col-span-2 font-display text-base text-forest">Company</p>
        {field("Company name", "companyName")}
        {field("Company phone", "companyPhone")}
        {field("Company address", "companyAddress")}
        {field("Store opening hours","storeHours")}
        {field("Company email", "companyEmail")}
        {field("Dispatch / return address", "dispatchAddress",{hint:"Verified physical sender address including PIN; printed on parcel labels."})}
        {field("Dispatch contact", "dispatchPhone")}
        {field("GSTIN", "gstin", { hint: "Verified merchant GSTIN; statutory documents are registered separately" })}
        {field("FSSAI licence", "fssai")}
        {field("CIN", "cin")}
        {field("Support email", "supportEmail")}
        {field("WhatsApp number", "whatsappNumber", { hint: "With country code, digits only" })}
      </div>

      <div className="grid gap-3 rounded-xl border border-border/70 bg-card p-4 shadow-sm sm:grid-cols-2">
        <p className="sm:col-span-2 font-display text-base text-forest">Shipping & returns</p>
        {field("Free shipping above (₹)", "freeShippingThreshold", { type: "number" })}
        {field("Shipping fee below threshold (₹)", "shippingFee", { type: "number" })}
        {field("Delivery SLA (days)", "deliverySlaDays", { type: "number" })}
        <label className="flex items-center gap-3 text-sm"><Switch aria-label="Enable cash on delivery" checked={form.codEnabled} onCheckedChange={v=>setForm({...form,codEnabled:v})}/>Enable cash on delivery</label>
        <div>
          <Label htmlFor="delivery-coverage" className="text-xs text-muted-foreground">Delivery coverage</Label>
          <select id="delivery-coverage" className="mt-1 h-10 w-full rounded-md border bg-card px-3 text-sm" value={form.deliveryPinPrefixes==="ALL_INDIA"?"ALL_INDIA":form.deliveryPinPrefixes==="DISABLED"?"DISABLED":"RESTRICTED"} onChange={e=>setForm({...form,deliveryPinPrefixes:e.target.value==="RESTRICTED"?"":e.target.value})}>
            <option value="RESTRICTED">Selected PIN prefixes only</option>
            <option value="ALL_INDIA">Pan-India delivery</option>
            <option value="DISABLED">Temporarily suspend deliveries</option>
          </select>
          {form.deliveryPinPrefixes==="ALL_INDIA"?<p className="mt-1 text-xs text-muted-foreground">Accepts correctly formatted Indian PIN codes. Enable only after merchant approval; actual courier coverage must be confirmed before dispatch.</p>:form.deliveryPinPrefixes==="DISABLED"?<p className="mt-1 text-xs text-muted-foreground">New orders cannot be placed while deliveries are suspended.</p>:<div className="mt-2"><Label htmlFor="serviceable-prefixes" className="text-xs text-muted-foreground">Serviceable PIN prefixes</Label><Input id="serviceable-prefixes" className="mt-1 bg-card" value={form.deliveryPinPrefixes} onChange={e=>setForm({...form,deliveryPinPrefixes:e.target.value})}/><p className="mt-1 text-xs text-muted-foreground">Comma-separated 3–6 digit prefixes. Empty blocks commercial checkout.</p></div>}
        </div>
        {field("Return window (days)", "returnWindowDays", { type: "number" })}
      </div>

      <div className="space-y-3 rounded-xl border border-border/70 bg-card p-4 shadow-sm">
        <p className="font-display text-base text-forest">Policies (shown on invoices & site)</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {field(
            "Minimum shelf life at sale (days)",
            "minShelfLifeDays",
            {
              type: "number",
              hint: "Batches with less remaining shelf life than this are never sold (FEFO guard).",
            }
          )}
        </div>
        {POLICY_FIELDS.map(([key, label]) => (
          <div key={key}>
            <Label htmlFor={`store-policy-${key}`} className="text-xs text-muted-foreground">{label}</Label>
            <Textarea id={`store-policy-${key}`}
              className="mt-1 bg-card"
              rows={3}
              value={form.policies[key]}
              onChange={(e) => setForm({ ...form, policies: { ...form.policies, [key]: e.target.value } })}
            />
          </div>
        ))}
      </div>

      </fieldset>
      {role==="SUPER_ADMIN"&&canManage&&<IntegrationStatus/>}
      {role==="SUPER_ADMIN"&&canManage&&<section className="rounded-xl border bg-card p-4 space-y-3"><h2 className="font-semibold">Search & Merchant Centre</h2><div className="grid gap-3 sm:grid-cols-2">{field("Homepage search title","searchTitle",{hint:"Leave blank to retain brand default; suggested 50–60 characters."})}{field("Homepage search description","searchDescription",{hint:"Use accurate merchant-approved claims."})}{field("Google Search Console verification token","googleVerification",{hint:"HTML tag content value only; not the entire tag."})}{field("Bing Webmaster verification token","bingVerification",{hint:"HTML tag content value only."})}</div><p className="text-sm"><a className="underline" href="/sitemap.xml" target="_blank" rel="noreferrer">View XML sitemap</a> · <a className="underline" href="/robots.txt" target="_blank" rel="noreferrer">View robots.txt</a></p><p className="text-xs text-muted-foreground">Save settings, then verify the approved domain in your own search account. Verification does not enable indexing.</p><p className="text-sm text-muted-foreground">Download the current catalogue for review. Confirm product identifiers, prices, imagery, food labels, delivery and returns before publication. Public feed requires hosting-level SEO release approval as well.</p><a className="underline text-sm" href="/api/admin/merchant-feed">Download draft product feed (XML)</a><label className="flex items-center gap-3 text-sm"><Switch checked={form.merchantFeedApproved} onCheckedChange={v=>setForm({...form,merchantFeedApproved:v})}/>Approve public merchant feed (save settings to apply)</label><p className="text-xs text-muted-foreground">Feed path: /api/merchant-feed. Google account verification and acceptance are separate.</p></section>}
      {role==="SUPER_ADMIN"&&canManage&&<section className="rounded-xl border bg-card p-4 space-y-3"><h2 className="font-semibold">Website analytics & privacy</h2>{field("Google Analytics measurement ID","analyticsMeasurementId",{hint:"G-… measurement ID; never enter a password or API secret."})}<label className="flex items-center gap-3 text-sm"><Switch checked={form.analyticsEnabled} onCheckedChange={v=>setForm({...form,analyticsEnabled:v})}/>Enable optional analytics (save to apply)</label><p className="text-xs text-muted-foreground">Requires commercial SEO release and visitor opt-in. Advertising is disabled. No customer contact or payment fields are sent. Configure the GA property and approved privacy notice before activation.</p></section>}
      {twoFA && STAFF_ROLES.includes(role) && (
        <div className="space-y-3 rounded-xl border border-border/70 bg-card p-4 shadow-sm">
          <p className="font-display text-base text-forest">Security — two-factor authentication</p>
          <p className="text-sm text-forest/85">
            Two-factor authentication:{" "}
            <span className={`font-bold ${twoFA.enabled ? "text-leaf-dark" : "text-destructive"}`}>
              {twoFA.enabled ? "ON" : "OFF"}
            </span>
            <span className="ml-2 text-xs text-muted-foreground">
              Requires a 6-digit code from an authenticator app on every staff sign-in.
            </span>
          </p>
          {!twoFA.enabled && !setup && (
            <Button size="sm" className="rounded-full bg-leaf-dark text-cream" disabled={twofaBusy} onClick={() => void startSetup()}>
              <ShieldCheck className="mr-1 h-3.5 w-3.5" aria-hidden />
              {twofaBusy ? "Starting…" : "Enable 2FA"}
            </Button>
          )}
          {!twoFA.enabled && setup && (
            <div className="space-y-2.5 rounded-xl border border-gold/40 bg-gold/10 p-3">
              <p className="text-xs text-forest/85">
                {setup.note ??
                  "Add this secret to your authenticator app, then confirm with a code."}{" "}
                Any authenticator app works — Google Authenticator, Authy or 1Password.
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-xs font-bold tracking-wider text-forest">
                  {setup.secret}
                </code>
                <Button size="sm" variant="outline" className="rounded-full" onClick={() => void copySecret(setup.secret)}>
                  <Copy className="mr-1 h-3.5 w-3.5" aria-hidden />
                  Copy
                </Button>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">otpauth URI (paste into an authenticator)</Label>
                <p className="mt-1 break-all rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-[0.65rem] text-forest/80">
                  {setup.otpauth}
                </p>
              </div>
              {totpInput("totp-enable", "6-digit code from the app", () => void confirmEnable(), "Confirm & enable")}
              <Button
                size="sm"
                variant="ghost"
                className="rounded-full text-muted-foreground"
                onClick={() => {
                  setSetup(null);
                  setCode("");
                }}
              >
                Cancel setup
              </Button>
            </div>
          )}
          {twoFA.enabled && (
            <div className="space-y-2">
              {totpInput(
                "totp-disable",
                "6-digit code to disable",
                () =>
                  confirm(
                    "Disable two-factor authentication? Sign-in will no longer ask for a code.",
                    () => void doDisable()
                  ),
                "Disable 2FA"
              )}
              <p className="text-[0.65rem] text-muted-foreground">
                Disabling removes the code requirement for your account — confirm the action with a
                valid code from your app.
              </p>
            </div>
          )}
        </div>
      )}

      {role === "SUPER_ADMIN" && canManage && (
        <div className="space-y-3 rounded-xl border border-border/70 bg-card p-4 shadow-sm">
          <p className="font-display text-base text-forest">Email templates (Communications)</p>
          <p className="text-xs text-muted-foreground">
            Transactional emails sent to customers. Use {"{{variables}}"} — see the default template
            body for the variables available on each key. Inactive templates are skipped.
          </p>
          {templates.length === 0 ? (
            <p className="text-sm text-muted-foreground">No templates found.</p>
          ) : (
            <Accordion type="multiple" className="rounded-xl border border-border/70 bg-secondary/30 px-4">
              {templates.map((t) => (
                <AccordionItem key={t.key} value={t.key}>
                  <AccordionTrigger className="text-sm font-semibold text-forest hover:no-underline">
                    <span className="flex items-center gap-2">
                      {t.name}
                      {!t.active && (
                        <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[0.6rem] font-bold uppercase text-destructive">
                          inactive
                        </span>
                      )}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent>
                    <TemplateEditor
                      tpl={t}
                      onSaved={(updated) =>
                        setTemplates((rows) => rows.map((r) => (r.key === updated.key ? updated : r)))
                      }
                    />
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}
        </div>
      )}

      {saveError&&<p role="alert" className="text-sm text-destructive">{saveError}</p>}
      {canManage&&<Button className="rounded-full bg-leaf-dark text-cream" disabled={busy} onClick={save}>
        <Save className="mr-1.5 h-4 w-4" aria-hidden />
        {busy ? "Saving…" : "Save settings"}
      </Button>}
    </div>
  );
}

function TemplateEditor({
  tpl,
  onSaved,
}: {
  tpl: EmailTemplateRow;
  onSaved: (t: EmailTemplateRow) => void;
}) {
  const [subject, setSubject] = React.useState(tpl.subject);
  const [body, setBody] = React.useState(tpl.body);
  const [active, setActive] = React.useState(tpl.active);
  const [busy, setBusy] = React.useState(false);

  const save = async () => {
    setBusy(true);
    const { ok, data } = await api<{ error?: string; template?: EmailTemplateRow }>(
      "/api/admin/email-templates",
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: tpl.key, subject, body, active }),
      }
    );
    setBusy(false);
    if (ok) {
      toast.success(`${tpl.name} template saved`);
      if (data.template) onSaved(data.template);
    } else toast.error(data.error ?? "Could not save the template");
  };

  return (
    <div className="space-y-2.5 pb-1">
      <div>
        <Label className="text-xs text-muted-foreground">Subject</Label>
        <Input className="mt-1 bg-card" value={subject} onChange={(e) => setSubject(e.target.value)} />
      </div>
      <div>
        <Label className="text-xs text-muted-foreground">Body (HTML)</Label>
        <Textarea
          className="mt-1 bg-card font-mono text-xs"
          rows={9}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>
      <div className="flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch checked={active} onCheckedChange={setActive} aria-label={`${tpl.name} template active`} />
          Active
        </label>
        <Button
          size="sm"
          className="rounded-full bg-leaf-dark text-cream"
          disabled={busy || subject.trim().length < 3 || body.trim().length < 10}
          onClick={() => void save()}
        >
          {busy ? "Saving…" : "Save template"}
        </Button>
      </div>
    </div>
  );
}
