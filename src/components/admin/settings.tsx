"use client";

// System settings (Section 2): company information, GSTIN, shipping and
// business policies. GSTIN presence switches invoices to full tax invoices.
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Loading, api } from "./shared";
import { Save } from "lucide-react";

type Settings = {
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  gstin: string;
  cin: string;
  fssai: string;
  freeShippingThreshold: number;
  shippingFee: number;
  codEnabled: boolean;
  deliverySlaDays: number;
  returnWindowDays: number;
  supportEmail: string;
  whatsappNumber: string;
  policies: { returns: string; shipping: string; privacy: string };
};

export function SettingsTab() {
  const [form, setForm] = React.useState<Settings | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    void (async () => {
      const { data } = await api<{ settings: Settings }>("/api/admin/settings");
      setForm(data.settings ?? null);
    })();
  }, []);

  if (!form) return <Loading />;

  const save = async () => {
    setBusy(true);
    const { ok, data } = await api<{ error?: string }>("/api/admin/settings", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(form),
    });
    setBusy(false);
    if (ok) toast.success("Settings saved — invoices and checkout use them immediately");
    else toast.error(data.error ?? "Could not save");
  };

  const field = (
    label: string,
    key: keyof Settings,
    props: { type?: string; hint?: string } = {}
  ) => (
    <div>
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Input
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

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-xl border border-border/70 bg-card p-4 shadow-sm sm:grid-cols-2">
        <p className="sm:col-span-2 font-display text-base text-forest">Company</p>
        {field("Company name", "companyName")}
        {field("Company phone", "companyPhone")}
        {field("Company address", "companyAddress")}
        {field("Company email", "companyEmail")}
        {field("GSTIN", "gstin", { hint: "Empty = simple invoice; filled = full GST tax invoice with CGST/SGST breakup" })}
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
        {field("Return window (days)", "returnWindowDays", { type: "number" })}
      </div>

      <div className="space-y-3 rounded-xl border border-border/70 bg-card p-4 shadow-sm">
        <p className="font-display text-base text-forest">Policies (shown on invoices & site)</p>
        {(
          [
            ["returns", "Returns policy"],
            ["shipping", "Shipping policy"],
            ["privacy", "Privacy policy"],
          ] as const
        ).map(([key, label]) => (
          <div key={key}>
            <Label className="text-xs text-muted-foreground">{label}</Label>
            <Textarea
              className="mt-1 bg-card"
              rows={3}
              value={form.policies[key]}
              onChange={(e) => setForm({ ...form, policies: { ...form.policies, [key]: e.target.value } })}
            />
          </div>
        ))}
      </div>

      <Button className="rounded-full bg-leaf-dark text-cream" disabled={busy} onClick={save}>
        <Save className="mr-1.5 h-4 w-4" aria-hidden />
        {busy ? "Saving…" : "Save settings"}
      </Button>
    </div>
  );
}
