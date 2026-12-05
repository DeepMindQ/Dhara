"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth, BACKEND_ON } from "@/lib/auth";
import { useUI } from "@/lib/ui";
import { Eye,EyeOff, Lock, Mail, Phone, UserRound, LogIn, ShieldCheck, KeyRound } from "lucide-react";

import {OfficialLogo} from "./logo";
function PasswordInput(props:React.ComponentProps<typeof Input>){
 const [visible,setVisible]=React.useState(false);
 return <><Input {...props} type={visible?"text":"password"} className={(props.className??"")+" pr-12"}/><button type="button" aria-label={visible?"Hide password":"Show password"} aria-pressed={visible} onClick={()=>setVisible(v=>!v)} className="absolute right-0 top-0 flex h-full w-11 items-center justify-center text-forest">{visible?<EyeOff className="h-4 w-4" aria-hidden="true"/>:<Eye className="h-4 w-4" aria-hidden="true"/>}</button></>;
}
/** OTP entry with dev-mode hint (no email provider configured server-side). */
function OtpStep({
  email,
  devCode,
  onVerified,
  onBack,onResend,
}: {
  email: string;
  devCode?: string;
  onVerified: (code: string) => Promise<boolean>;
  onBack: () => void;onResend:()=>Promise<{ok:boolean;error?:string}>;
}) {
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [remaining,setRemaining]=React.useState(60),[resending,setResending]=React.useState(false);
  React.useEffect(()=>{if(remaining<=0)return;const timer=window.setTimeout(()=>setRemaining(n=>Math.max(0,n-1)),1000);return()=>window.clearTimeout(timer);},[remaining]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-leaf/30 bg-leaf/10 p-3 text-sm">
        <p className="flex items-center gap-2 font-semibold text-forest">
          <ShieldCheck className="h-4 w-4 text-leaf-dark" aria-hidden />
          Verify your email
        </p>
        <p className="mt-1 text-forest/80">
          Enter the 6-digit verification code for <strong>{email}</strong>. Check your inbox and spam folder.
        </p>
        {devCode && (
          <p className="mt-2 rounded-lg bg-gold/20 px-2 py-1 font-mono text-xs text-forest">
            Dev mode (no email provider): your code is{" "}
            <strong className="tracking-widest">{devCode}</strong>
          </p>
        )}
      </div>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (code.length !== 6) {
            setError("Enter the 6-digit code");
            return;
          }
          setBusy(true);
          try{const ok=await onVerified(code);if(!ok)setError("That code is wrong or has expired");}catch{setError("Verification unavailable. Please retry.");}finally{setBusy(false);}
        }}
      >
        <Input
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="6-digit code"
          className="h-12 bg-background text-center font-mono text-lg tracking-[0.4em]"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          aria-label="Verification code"
        />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="min-h-11 w-full rounded-full bg-primary font-semibold text-primary-foreground" disabled={busy}>
          {busy ? "Verifying…" : "Verify & continue"}
        </Button>
      </form>
      <Button type="button" variant="outline" className="w-full" disabled={busy||resending||remaining>0} onClick={async()=>{setResending(true);setError("");try{const result=await onResend();if(!result.ok){setError(result.error??"Could not resend code");return;}setRemaining(60);setCode("");toast.info("Verification code requested");}catch{setError("Could not request a code. Please retry.");}finally{setResending(false);}}}>{resending?"Requesting…":remaining>0?"Resend code in "+remaining+"s":"Resend verification code"}</Button>
      <button
        type="button"
        disabled={busy||resending}
        onClick={onBack}
        className="min-h-11 w-full text-center text-sm text-muted-foreground underline-offset-2 hover:underline"
      >
        ← Back
      </button>
    </div>
  );
}

export function AuthDialog(){const open=useUI(s=>s.authOpen);return open?<AuthDialogInner/>:null;}
function AuthDialogInner() {
  const open = useUI((s) => s.authOpen);
  const setAuthOpen = useUI((s) => s.setAuthOpen);
  const { user, login, signup, verifyOtp, resendOtp, forgotPassword, resetPassword } = useAuth();

  const [tab, setTab] = React.useState<"login" | "signup">("login");
  const [loginEmail, setLoginEmail] = React.useState("");
  const [loginPass, setLoginPass] = React.useState("");
  const [suName, setSuName] = React.useState("");
  const [suEmail, setSuEmail] = React.useState("");
  const [suPhone, setSuPhone] = React.useState("");
  const [suPass, setSuPass] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  // OTP step state
  const [otpEmail, setOtpEmail] = React.useState<string | null>(null);
  const [otpDev, setOtpDev] = React.useState<string | undefined>(undefined);

  // forgot-password state
  const [forgotOpen, setForgotOpen] = React.useState(false);
  const [fpEmail, setFpEmail] = React.useState("");
  const [fpDev, setFpDev] = React.useState<string | undefined>(undefined);
  const [fpCode, setFpCode] = React.useState("");
  const [fpPass, setFpPass] = React.useState("");
  const [fpStep, setFpStep] = React.useState<"email" | "reset">("email");

  // if already logged in, close the dialog
  React.useEffect(() => {
    if (user && open) setAuthOpen(false);
  }, [user, open, setAuthOpen]);

  const doLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPass) {
      setError("Enter your email and password");
      return;
    }
    setBusy(true);
    const res = await login(loginEmail, loginPass);
    setBusy(false);
    if (!res.ok) {
      if (res.needsVerification) {
        // account exists but unverified — go straight to OTP step
        setOtpEmail(loginEmail.trim().toLowerCase());
        try{const r=await resendOtp(loginEmail);setOtpDev(r.devCode);if(!r.ok)toast.info("Use your existing verification code or request another when available.");}catch{toast.error("Could not request verification code");}
        setBusy(false);
        return;
      }
      setError(res.error ?? "No account found with that email and password");
      return;
    }
    setError("");
    toast.success("Welcome back!");
    setAuthOpen(false);
    setLoginPass("");
  };

  const doSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suName.trim() || !suEmail.trim() || suPass.length < 6) {
      setError("Fill your name, email and a 6+ character password");
      return;
    }
    setBusy(true);
    const res = await signup(suName, suEmail, suPass, suPhone || undefined);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Could not create the account");
      return;
    }
    setError("");
    if (res.needsVerification && BACKEND_ON) {
      setOtpEmail(suEmail.trim().toLowerCase());
      setOtpDev(res.devCode);
      toast.info("Account created — one last step: verify your email");
    } else {
      toast.success("Welcome to Dhara Naturals!");
      setAuthOpen(false);
    }
  };

  const doForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fpEmail.trim()) {
      setError("Enter your email");
      return;
    }
    setBusy(true);
    const res = await forgotPassword(fpEmail).catch(()=>({ok:false,error:"Connection interrupted. Please retry.",devCode:undefined}));
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Could not start the reset");
      return;
    }
    setFpDev(res.devCode);
    setFpStep("reset");
    setError("");
  };

  const doReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fpCode.length !== 6 || fpPass.length < 6) {
      setError("Enter the 6-digit code and a new 6+ character password");
      return;
    }
    setBusy(true);
    const res = await resetPassword(fpEmail, fpCode, fpPass).catch(()=>({ok:false,error:"Connection interrupted. Please retry."}));
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Reset failed");
      return;
    }
    setError("");
    toast.success("Password updated — you're logged in");
    setAuthOpen(false);
    setForgotOpen(false);
    setFpStep("email");
    setFpCode("");
    setFpPass("");
  };

  return (
    <Dialog open={open} onOpenChange={v=>{if(!busy)setAuthOpen(v);}}>
      <DialogContent data-customer-auth="true" className="max-h-[94dvh] gap-4 overflow-y-auto overscroll-contain rounded-2xl border-border bg-card p-5 text-card-foreground shadow-2xl sm:max-w-md sm:p-6">
        <DialogHeader className="items-center text-center sm:text-center">
          <OfficialLogo className="mx-auto mb-2 w-28 sm:w-36"/>
          <DialogTitle className="font-display text-2xl font-semibold text-forest">
            {forgotOpen ? "Reset your password" : "Your Dhara account"}
          </DialogTitle>
          <DialogDescription className="text-forest/70">
            {forgotOpen
              ? "We'll send a one-time code to your email."
              : "Order history, addresses, returns and refunds — all in one place."}
          </DialogDescription>
        </DialogHeader>

        {otpEmail ? (
          <OtpStep
            email={otpEmail}
            devCode={otpDev}
            onResend={async()=>{const r=await resendOtp(otpEmail);if(r.ok)setOtpDev(r.devCode);return r;}}
            onVerified={async (code) => {
              const res = await verifyOtp(otpEmail, code);
              if (res.ok) {
                toast.success("Email verified — welcome to Dhara Naturals!");
                setAuthOpen(false);
                setOtpEmail(null);
                setOtpDev(undefined);
                return true;
              }
              return false;
            }}
            onBack={() => {
              setOtpEmail(null);
              setOtpDev(undefined);
            }}
          />
        ) : forgotOpen ? (
          fpStep === "email" ? (
            <form className="space-y-3" onSubmit={doForgot}>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/40" aria-hidden />
                <Input
                  type="email"
                  placeholder="Your account email"
                  className="h-12 bg-background pl-9"
                  value={fpEmail}
                  onChange={(e) => setFpEmail(e.target.value)}
                  aria-label="Email address"
                />
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="min-h-11 w-full rounded-full bg-primary font-semibold text-primary-foreground" disabled={busy}>
                {busy ? "Sending…" : "Send reset code"}
              </Button>
              <button
                type="button"
                onClick={() => {
                  setForgotOpen(false);
                  setError("");
                }}
                className="min-h-11 w-full text-center text-sm text-muted-foreground underline-offset-2 hover:underline"
              >
                ← Back to login
              </button>
            </form>
          ) : (
            <form className="space-y-3" onSubmit={doReset}>
              {fpDev && (
                <p className="rounded-lg bg-gold/20 px-2 py-1 font-mono text-xs text-forest">
                  Dev mode: your code is{" "}
                  <strong className="tracking-widest">{fpDev}</strong>
                </p>
              )}
              <Input
                inputMode="numeric"
                placeholder="6-digit code"
                className="h-12 bg-background text-center font-mono text-lg tracking-[0.4em]"
                value={fpCode}
                onChange={(e) => setFpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                aria-label="Reset code"
              />
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/40" aria-hidden />
                <PasswordInput
                  type="password"
                  placeholder="New password (min 6 characters)"
                  autoComplete="new-password" maxLength={72}
                  className="h-12 bg-background pl-9"
                  value={fpPass}
                  onChange={(e) => setFpPass(e.target.value)}
                  aria-label="New password"
                />
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="min-h-11 w-full rounded-full bg-primary font-semibold text-primary-foreground" disabled={busy}>
                {busy ? "Updating…" : "Set new password"}
              </Button>
            </form>
          )
        ) : (
          <Tabs value={tab} onValueChange={v=>{if(!busy){setTab(v as "login"|"signup");setError("");setLoginPass("");setSuPass("");}}}>
            <TabsList className="grid h-12 w-full grid-cols-2 bg-secondary">
              <TabsTrigger value="login">Log in</TabsTrigger>
              <TabsTrigger value="signup">Create account</TabsTrigger>
            </TabsList>

            <TabsContent value="login" className="mt-4">
              <form className="space-y-3" onSubmit={doLogin}>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/40" aria-hidden />
                  <Input
                    type="email"
                    placeholder="Email address" autoComplete="email"
                    className="h-12 bg-background pl-9"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    aria-label="Email address"
                  />
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/40" aria-hidden />
                  <PasswordInput
                    type="password"
                    placeholder="Password"
                    autoComplete="current-password"
                    className="h-12 bg-background pl-9"
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    aria-label="Password"
                  />
                </div>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <Button type="submit" className="min-h-11 w-full rounded-full bg-primary font-semibold text-primary-foreground" disabled={busy}>
                  <LogIn className="mr-1.5 h-4 w-4" aria-hidden />
                  {busy ? "Logging in…" : "Log in"}
                </Button>
                {BACKEND_ON && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotOpen(true);
                      setError("");
                      setFpStep("email");
                    }}
                    className="min-h-11 w-full text-center text-sm text-muted-foreground underline-offset-2 hover:underline"
                  >
                    Forgot your password?
                  </button>
                )}
              </form>
            </TabsContent>

            <TabsContent value="signup" className="mt-4">
              <form className="space-y-3" onSubmit={doSignup}>
                <div className="relative">
                  <UserRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/40" aria-hidden />
                  <Input
                    placeholder="Full name"
                    autoComplete="name"
                    className="h-12 bg-background pl-9"
                    value={suName}
                    onChange={(e) => setSuName(e.target.value)}
                    aria-label="Full name"
                  />
                </div>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/40" aria-hidden />
                  <Input
                    type="email"
                    placeholder="Email address" autoComplete="email"
                    className="h-12 bg-background pl-9"
                    value={suEmail}
                    onChange={(e) => setSuEmail(e.target.value)}
                    aria-label="Email address"
                  />
                </div>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/40" aria-hidden />
                  <Input
                    type="tel"
                    placeholder="Mobile (optional)"
                    className="h-12 bg-background pl-9"
                    value={suPhone}
                    onChange={(e) => setSuPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    aria-label="Mobile number"
                  />
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/40" aria-hidden />
                  <PasswordInput
                    type="password"
                    placeholder="Password (min 6 characters)"
                    autoComplete="new-password" maxLength={72}
                    className="h-12 bg-background pl-9"
                    value={suPass}
                    onChange={(e) => setSuPass(e.target.value)}
                    aria-label="Password"
                  />
                </div>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <Button type="submit" className="min-h-11 w-full rounded-full bg-primary font-semibold text-primary-foreground" disabled={busy}>
                  Create my account
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
