"use client";

// User & role management (Section 2/5) — Super Admin only. Create staff
// accounts in the four roles; the permission matrix is enforced server-side.
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyRow, Loading, api, fmtDay } from "./shared";
import { Plus, ShieldCheck, Ban } from "lucide-react";

type Staff = {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  totpEnabled:boolean;
  staffRevision?:number;
  lastLoginAt: string | null;
  createdAt: string;
  lockedUntil?:string|null;actions30?:number;lastActionAt?:string|null;
};

const ROLE_SCOPE: Record<string, string> = {
  SUPER_ADMIN: "everything — settings, users, finance, operations",
  OPERATIONS: "orders, products, inventory, coupons, support",
  FINANCE: "payments, refunds, reconciliation, financial reports",
  SUPPORT: "orders, tickets, customer view",
};

export function StaffTab({ meId,request=api,demo=false }: { meId: string;request?:typeof api;demo?:boolean }) {
  const [rows, setRows] = React.useState<Staff[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error,setError]=React.useState(false);
  const [permissions,setPermissions]=React.useState<{module:string;roles:Record<string,string>}[]>([]);
  const [roleFilter,setRoleFilter]=React.useState("");
  const [stateFilter,setStateFilter]=React.useState("");
  const [recovery,setRecovery]=React.useState<Staff|null>(null);
  const [newPassword,setNewPassword]=React.useState("");const [confirmPassword,setConfirmPassword]=React.useState("");const [reason,setReason]=React.useState("");
  const [query,setQuery]=React.useState("");
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ name: "", email: "", password: "", role: "OPERATIONS" });
  const [busy, setBusy] = React.useState(false);
  const [commandError,setCommandError]=React.useState("");
  const operation=React.useRef(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try{const {ok,data}=await request<{staff:Staff[];permissions:{module:string;roles:Record<string,string>}[]}>("/api/admin/users");if(!ok)throw Error();setRows(data.staff??[]);setPermissions(data.permissions??[]);setError(false);}catch{setError(true);}finally{setLoading(false);}
  }, [request]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    if(operation.current)return;operation.current=true;setBusy(true);setCommandError("");
    try{
      const {ok,data}=await request<{error?:string}>("/api/admin/users",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(form)});
      if(!ok)throw Error(data.error??"Could not create the account");
      toast.success(demo?"Sample employee saved":`${form.name} can sign in as ${form.role}`);
      setOpen(false);setForm({name:"",email:"",password:"",role:"OPERATIONS"});await load();
    }catch(e){const message=(e as Error).message;setCommandError(message);toast.error(message);}finally{operation.current=false;setBusy(false);}
  };

  const patch = async (s:Staff,body:Record<string,unknown>,msg:string)=>{
    if(operation.current)return;
    if(!body.reason&&(body.role||body.isActive!==undefined)){const why=window.prompt("Record the reason for this access change (min 8 characters)");if(!why||why.trim().length<8)return;body={...body,reason:why.trim()};}
    if(!window.confirm(`${msg} for ${s.name}?`))return;
    operation.current=true;setBusy(true);setCommandError("");
    try{const {ok,data}=await request<{error?:string}>("/api/admin/users",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({id:s.id,revision:s.staffRevision,...body})});if(!ok)throw Error(data.error??"Failed");toast.success(msg);await load();}
    catch(e){const message=(e as Error).message;setCommandError(message);toast.error(message);}finally{operation.current=false;setBusy(false);}
  };

  const visible=rows.filter(s=>(s.name+" "+s.email+" "+s.role).toLowerCase().includes(query.toLowerCase())&&(!roleFilter||s.role===roleFilter)&&(!stateFilter||(stateFilter==="active"?s.isActive:stateFilter==="disabled"?!s.isActive:stateFilter==="mfa"?s.isActive&&!s.totpEnabled:Boolean(s.lockedUntil&&new Date(s.lockedUntil)>new Date()))));
  const strong=newPassword.length>=12&&newPassword.length<=72&&/[A-Z]/.test(newPassword)&&/[a-z]/.test(newPassword)&&/[0-9]/.test(newPassword)&&/[^A-Za-z0-9]/.test(newPassword);
  async function recover(){if(operation.current||!recovery||!strong||newPassword!==confirmPassword||reason.trim().length<8)return;operation.current=true;setBusy(true);setCommandError("");try{const {ok,data}=await request<{error?:string}>("/api/admin/users",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({id:recovery.id,revision:recovery.staffRevision,resetPassword:newPassword,reason})});if(!ok)throw Error(data.error??"Recovery failed");toast.success("Password changed; existing sessions revoked. MFA unchanged.");setRecovery(null);setNewPassword("");setConfirmPassword("");setReason("");await load();}catch(e){const message=(e as Error).message;setCommandError(message);toast.error(message);}finally{operation.current=false;setBusy(false);}}
  return (
    <div className="space-y-3">
      {commandError&&!open&&!recovery&&<div role="alert" className="rounded border p-3 text-destructive">{commandError} <Button variant="outline" disabled={busy} onClick={()=>{setCommandError("");void load();}}>Refresh employee directory</Button></div>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{[["Employee accounts",rows.length],["Active employees",rows.filter(s=>s.isActive).length],["Awaiting MFA enrollment",rows.filter(s=>s.isActive&&!s.totpEnabled).length],["Suspended",rows.filter(s=>!s.isActive).length],["Login locked",rows.filter(s=>s.lockedUntil&&new Date(s.lockedUntil)>new Date()).length]].map(([label,value])=><div key={label} className="rd15-kpi min-w-0 rounded-xl border bg-card p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="break-words text-2xl font-semibold">{value}</p></div>)}</div>
      <p className="text-sm text-muted-foreground">Create employee login accounts, assign responsibilities and manage access. Staff must enrol in two-factor authentication before entering the production workspace.</p>
      <div className="flex flex-wrap items-center justify-between gap-2"><Input className="max-w-xs" placeholder="Find employee by name or email" value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="Filter employee role" className="rounded border bg-card p-2 text-sm" value={roleFilter} onChange={e=>setRoleFilter(e.target.value)}><option value="">All roles</option>{Object.keys(ROLE_SCOPE).map(r=><option key={r}>{r}</option>)}</select><select aria-label="Filter employee state" className="rounded border bg-card p-2 text-sm" value={stateFilter} onChange={e=>setStateFilter(e.target.value)}>{[["","All states"],["active","Active"],["disabled","Suspended"],["mfa","MFA outstanding"],["locked","Locked"]].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><Button size="sm" className="rounded-full bg-leaf-dark text-cream" disabled={busy} onClick={() => {setCommandError("");setOpen(true);}}>
          <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />
          Create employee
        </Button>
      </div>
      {error?<div className="rounded-xl border p-4">Employee directory unavailable. <Button variant="outline" onClick={()=>void load()}>Retry</Button></div>:loading ? (
        <Loading />
      ) : (
        <div className="rd15-register min-w-0 overflow-x-auto rounded-xl border border-border/70 bg-card shadow-sm" tabIndex={0} role="region" aria-label="Employee directory">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-2.5">Staff</th>
                <th className="px-4 py-2.5">Role & scope</th>
                <th className="px-4 py-2.5">Last login</th>
                <th className="px-4 py-2.5">State</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <EmptyRow colSpan={5} text="No staff accounts." />
              ) : (
                visible.map((s) => (
                  <tr key={s.id} className="border-b border-border/40 last:border-0">
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-forest">
                        {s.name}
                        {s.id === meId && <span className="ml-2 rounded-full bg-leaf/15 px-2 py-0.5 text-[0.65rem] font-bold text-leaf-dark">you</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">{s.email}</p>
                    </td>
                    <td className="px-4 py-2.5">
                      <Select
                        value={s.role}
                        onValueChange={(v) => void patch(s, { role: v }, "Change role")}
                        disabled={busy||s.id === meId}
                      >
                        <SelectTrigger className="h-8 w-44 rounded-full bg-card text-xs" aria-label={`Role for ${s.name}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.keys(ROLE_SCOPE).map((r) => (
                            <SelectItem key={r} value={r}>
                              {r}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="mt-1 text-[0.68rem] text-muted-foreground">{ROLE_SCOPE[s.role]}</p>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {s.lastLoginAt ? fmtDay(s.lastLoginAt) : "never"}<p className="mt-1">{s.actions30??0} audited actions / 30d</p>{s.lastActionAt&&<p>Last recorded action: {fmtDay(s.lastActionAt)}</p>}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          s.isActive ? "bg-leaf/15 text-leaf-dark" : "bg-destructive/10 text-destructive"
                        }`}
                      >
                        {s.isActive ? "active" : "disabled"}
                      </span><p className="mt-1 text-xs text-muted-foreground">{s.totpEnabled?"MFA enrolled":"MFA enrollment required"}</p>{s.lockedUntil&&new Date(s.lockedUntil)>new Date()&&<p className="text-xs font-medium text-destructive">Login locked</p>}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap justify-end gap-1">
                        {!demo&&s.id!==meId&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>{setCommandError("");setRecovery(s);setNewPassword("");setConfirmPassword("");setReason("");}}>Reset password</Button>}{s.id!==meId&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>{const name=window.prompt("Employee display name",s.name);if(name?.trim()&&name.trim()!==s.name)void patch(s,{name:name.trim()},"Update employee name");}}>Edit name</Button>}{s.id!==meId&&<details className="text-xs"><summary className="cursor-pointer rounded border px-2 py-1">Security</summary><div className="mt-1 flex flex-col gap-1">{[["revokeSessions","Revoke all sessions"],["unlock","Unlock login"],["resetMfa","Reset MFA enrollment"]].map(([key,label])=><Button key={key} size="sm" variant="outline" disabled={busy} onClick={()=>{const reason=window.prompt("Identity verified? Record reason (min 8 characters)");if(reason&&reason.trim().length>=8)void patch(s,{[key]:true,reason},label);}}>{label}</Button>)}</div></details>}
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 rounded-full"
                          disabled={busy||s.id === meId}
                          onClick={() =>
                            void patch(
                              s,
                              { isActive: !s.isActive },
                              s.isActive ? "Disable account" : "Re-enable account"
                            )
                          }
                        >
                          {s.isActive ? (
                            <>
                              <Ban className="mr-1 h-3 w-3" aria-hidden />
                              Disable
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="mr-1 h-3 w-3" aria-hidden />
                              Enable
                            </>
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Module-level permissions are enforced in every admin API route — role changes take effect on the
        staff member's next request.
      </p>

      {permissions.length>0&&<section className="rounded-lg border bg-card p-3"><h2 className="font-semibold">Role permission matrix</h2><p className="text-xs text-muted-foreground">Server-enforced module access. Individual routes may impose stricter finance, owner or evidence controls.</p><div className="rd15-register min-w-0 overflow-x-auto" tabIndex={0} role="region" aria-label="Role permission matrix"><table className="mt-2 w-full min-w-[620px] text-xs"><thead><tr>{["Module",...Object.keys(ROLE_SCOPE)].map(r=><th key={r} className="border-b p-2 text-left">{r}</th>)}</tr></thead><tbody>{permissions.map(p=><tr key={p.module}><th className="border-b p-2 text-left capitalize">{p.module}</th>{Object.keys(ROLE_SCOPE).map(r=><td key={r} className={"border-b p-2 "+(p.roles[r]==="Manage"?"text-emerald-700":p.roles[r]==="None"?"text-muted-foreground":"")}>{p.roles[r]}</td>)}</tr>)}</tbody></table></div></section>}
      {recovery&&<Dialog open onOpenChange={o=>{if(!o&&!busy){setRecovery(null);setNewPassword("");setConfirmPassword("");setReason("");}}}><DialogContent className="rd15-editor max-w-md"><DialogHeader><DialogTitle>Reset employee password</DialogTitle></DialogHeader>{commandError&&<p role="alert" className="text-sm text-destructive">{commandError}</p>}<p className="text-sm">Verify the identity of {recovery.name} before proceeding. Share the replacement password privately. Existing sessions will be revoked; MFA remains required and unchanged.</p><fieldset disabled={busy} className="space-y-2 min-w-0"><Label htmlFor="recovery-password">New password (12+ characters)</Label><Input id="recovery-password" type="password" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)}/><Label htmlFor="recovery-confirm">Confirm password</Label><Input id="recovery-confirm" type="password" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/><Label htmlFor="recovery-reason">Verified recovery reason</Label><Input id="recovery-reason" value={reason} onChange={e=>setReason(e.target.value)}/><Button disabled={busy||!strong||newPassword!==confirmPassword||reason.trim().length<8} onClick={()=>void recover()}>Reset password & revoke sessions</Button></fieldset></DialogContent></Dialog>}
      {open && (
        <Dialog open onOpenChange={(o) => {if(!o&&!busy){setOpen(false);setCommandError("");setForm({name:"",email:"",password:"",role:"OPERATIONS"});}}}>
          <DialogContent className="rd15-editor max-w-md rounded-2xl bg-background">
            <DialogHeader>
              <DialogTitle className="font-display text-lg text-forest">Create employee</DialogTitle>
            </DialogHeader>
            {commandError&&<p role="alert" className="text-sm text-destructive">{commandError}</p>}
            <fieldset disabled={busy} className="space-y-2.5">
              <div>
                <Label htmlFor="employee-name" className="text-xs text-muted-foreground">Name</Label>
                <Input id="employee-name" className="mt-1 bg-card" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="employee-email" className="text-xs text-muted-foreground">Email (login)</Label>
                <Input id="employee-email" className="mt-1 bg-card" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="employee-password" className="text-xs text-muted-foreground">{demo?"No password required for sample record":"Password (min 12)"}</Label>
                <Input id="employee-password" disabled={demo} className="mt-1 bg-card" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Role</Label>
                <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
                  <SelectTrigger aria-label="Employee role" className="mt-1 bg-card">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.keys(ROLE_SCOPE).map((r) => (
                      <SelectItem key={r} value={r}>
                        {r}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="mt-1 text-[0.68rem] text-muted-foreground">{ROLE_SCOPE[form.role]}</p>
              </div>
              <Button className="w-full rounded-full bg-leaf-dark text-cream" disabled={busy || (!demo&&form.password.length < 12) || !form.email.includes("@")} onClick={create}>
                {busy ? "Creating…" : "Create account"}
              </Button>
            </fieldset>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
