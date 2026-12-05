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
import {OfficialLogo} from "./logo";
import { Lock, Mail, Phone, UserRound, LogIn, ShieldCheck, KeyRound, Eye, EyeOff } from "lucide-react";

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
  onBack: () => void;
  onResend:()=>Promise<{ok:boolean;error?:string;retryAfterSeconds?:number}>;
}) {
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [wait,setWait]=React.useState(60),[resending,setResending]=React.useState(false);
  React.useEffect(()=>{if(wait<=0)return;const timer=window.setTimeout(()=>setWait(v=>Math.max(0,v-1)),1000);return()=>window.clearTimeout(timer);},[wait]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-leaf/30 bg-leaf/10 p-3 text-sm">
        <p className="flex items-center gap-2 font-semibold text-forest">
          <ShieldCheck className="h-4 w-4 text-leaf-dark" aria-hidden />
          Verify your email
        </p>
        <p className="mt-1 text-forest/80">
          Enter the 6-digit verification code for <strong>{email}</strong>.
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
          className="text-center font-mono text-lg tracking-[0.4em]"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          aria-label="Verification code"
        />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full bg-leaf-dark text-cream" disabled={busy}>
          {busy ? "Verifying…" : "Verify & continue"}
        </Button>
      </form>
      <Button type="button" variant="outline" className="w-full" disabled={wait>0||resending||busy} onClick={async()=>{setResending(true);setError("");try{const r=await onResend();if(r.ok){setCode("");setWait(60);toast.info("Verification request processed");}else{setError(r.error??"Could not request a new code");setWait(r.retryAfterSeconds??0);}}catch{setError("Could not request a new code");}finally{setResending(false);}}}>{wait>0?"Resend code in "+wait+"s":resending?"Requesting code…":"Resend code"}</Button>
      <button
        type="button"
        onClick={onBack}
        className="w-full text-center text-sm text-forest/70 underline-offset-2 hover:underline"
      >
        ← Back
      </button>
    </div>
  );
}

export function AuthDialog() {
  const open = useUI((s) => s.authOpen);
  const setAuthOpen = useUI((s) => s.setAuthOpen);
  const { user, login, signup, verifyOtp, resendOtp, forgotPassword, resetPassword } = useAuth();

  const [tab, setTab] = React.useState<"login" | "signup">("login");
  const [loginEmail, setLoginEmail] = React.useState("");
  const [loginPass, setLoginPass] = React.useState("");
  const [showPassword,setShowPassword]=React.useState(false);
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
        try{const r=await resendOtp(loginEmail);setOtpDev(r.devCode);if(!r.ok)setError(r.error??"Could not request verification code");}catch{setError("Could not request verification code");}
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
    <Dialog open={open} onOpenChange={next=>{if(busy)return;if(!next){setLoginPass("");setSuPass("");setFpPass("");setFpCode("");setOtpEmail(null);setOtpDev(undefined);setFpDev(undefined);setForgotOpen(false);setFpStep("email");setShowPassword(false);setError("");}setAuthOpen(next);}}>
      <DialogContent className="max-h-[92dvh] max-w-md overflow-y-auto rounded-2xl border-cream/60 bg-linen sm:max-w-md"><OfficialLogo className="mx-auto w-40"/>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-forest">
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
                  className="pl-9"
                  value={fpEmail}
                  onChange={(e) => setFpEmail(e.target.value)}
                  aria-label="Email address"
                />
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full bg-leaf-dark text-cream" disabled={busy}>
                {busy ? "Sending…" : "Send reset code"}
              </Button>
              <button
                type="button"
                onClick={() => {
                  setForgotOpen(false);
                  setError("");
                }}
                className="w-full text-center text-sm text-forest/70 underline-offset-2 hover:underline"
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
                className="text-center font-mono text-lg tracking-[0.4em]"
                value={fpCode}
                onChange={(e) => setFpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                aria-label="Reset code"
              />
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/40" aria-hidden />
                <Input
                  type={showPassword?"text":"password"}
                  placeholder="New password (min 6 characters)"
                  className="pl-9 pr-12" autoComplete="new-password" maxLength={72}
                  value={fpPass}
                  onChange={(e) => setFpPass(e.target.value)}
                  aria-label="New password"
                /><button type="button" aria-label={showPassword?"Hide password":"Show password"} onClick={()=>setShowPassword(v=>!v)} className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground">{showPassword?<EyeOff className="h-4 w-4" aria-hidden="true"/>:<Eye className="h-4 w-4" aria-hidden="true"/>}</button>
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full bg-leaf-dark text-cream" disabled={busy}>
                {busy ? "Updating…" : "Set new password"}
              </Button>
            </form>
          )
        ) : (
          <Tabs value={tab} onValueChange={(v) => {setTab(v as "login" | "signup");setShowPassword(false);setError("");}}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Log in</TabsTrigger>
              <TabsTrigger value="signup">Create account</TabsTrigger>
            </TabsList>

            <TabsContent value="login" className="mt-4">
              <form className="space-y-3" onSubmit={doLogin}>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/40" aria-hidden />
                  <Input
                    type="email"
                    placeholder="Email address"
                    className="pl-9"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    aria-label="Email address"
                  />
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/40" aria-hidden />
                  <Input
                    type={showPassword?"text":"password"}
                    placeholder="Password"
                    className="pl-9 pr-12" autoComplete="current-password" maxLength={72}
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    aria-label="Password"
                  /><button type="button" aria-label={showPassword?"Hide password":"Show password"} onClick={()=>setShowPassword(v=>!v)} className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground">{showPassword?<EyeOff className="h-4 w-4" aria-hidden="true"/>:<Eye className="h-4 w-4" aria-hidden="true"/>}</button>
                </div>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <Button type="submit" className="w-full bg-leaf-dark text-cream" disabled={busy}>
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
                    className="w-full text-center text-sm text-forest/70 underline-offset-2 hover:underline"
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
                    className="pl-9"
                    value={suName}
                    onChange={(e) => setSuName(e.target.value)}
                    aria-label="Full name"
                  />
                </div>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/40" aria-hidden />
                  <Input
                    type="email"
                    placeholder="Email address"
                    className="pl-9"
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
                    className="pl-9"
                    value={suPhone}
                    onChange={(e) => setSuPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    aria-label="Mobile number"
                  />
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/40" aria-hidden />
                  <Input
                    type={showPassword?"text":"password"}
                    placeholder="Password (min 6 characters)"
                    className="pl-9 pr-12" autoComplete="new-password" maxLength={72}
                    value={suPass}
                    onChange={(e) => setSuPass(e.target.value)}
                    aria-label="Password"
                  /><button type="button" aria-label={showPassword?"Hide password":"Show password"} onClick={()=>setShowPassword(v=>!v)} className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground">{showPassword?<EyeOff className="h-4 w-4" aria-hidden="true"/>:<Eye className="h-4 w-4" aria-hidden="true"/>}</button>
                </div>
                <p className="text-xs text-muted-foreground">Use 6–72 characters; a longer, unique password is recommended.</p>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <Button type="submit" className="w-full bg-leaf-dark text-cream" disabled={busy}>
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
