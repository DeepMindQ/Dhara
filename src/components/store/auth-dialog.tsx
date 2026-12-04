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
import { useAuth } from "@/lib/auth";
import { useUI } from "@/lib/ui";
import { Lock, Mail, Phone, UserRound, LogIn } from "lucide-react";

function fieldError(v: string) {
  return v.length > 0 ? undefined : "This field is required";
}

export function AuthDialog() {
  const open = useUI((s) => s.authOpen);
  const setAuthOpen = useUI((s) => s.setAuthOpen);
  const { user, login, signup } = useAuth();

  const [tab, setTab] = React.useState<"login" | "signup">("login");
  const [loginEmail, setLoginEmail] = React.useState("");
  const [loginPass, setLoginPass] = React.useState("");
  const [suName, setSuName] = React.useState("");
  const [suEmail, setSuEmail] = React.useState("");
  const [suPhone, setSuPhone] = React.useState("");
  const [suPass, setSuPass] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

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
      setError("Fill your name, email and a password of at least 6 characters");
      return;
    }
    setBusy(true);
    const res = await signup(suName, suEmail, suPass, suPhone || undefined);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "An account with this email already exists — try logging in");
      return;
    }
    setError("");
    toast.success(`Welcome to Dhara Naturals, ${suName.split(" ")[0]}!`, {
      description: "Your orders and subscriptions will be tracked in your account.",
    });
    setAuthOpen(false);
    setSuPass("");
  };

  return (
    <Dialog open={open} onOpenChange={setAuthOpen}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-2xl text-forest">
            <LogIn className="h-5 w-5 text-leaf-dark" aria-hidden="true" />
            Your Dhara account
          </DialogTitle>
          <DialogDescription>
            Track orders, manage monthly subscriptions and see your reviews.
            Checkout stays simple — no account needed to buy.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => { setTab(v as typeof tab); setError(""); }}>
          <TabsList className="w-full rounded-full bg-secondary/70 p-1">
            <TabsTrigger value="login" className="rounded-full data-[state=active]:bg-card">
              Log in
            </TabsTrigger>
            <TabsTrigger value="signup" className="rounded-full data-[state=active]:bg-card">
              Create account
            </TabsTrigger>
          </TabsList>

          <TabsContent value="login" className="mt-4">
            <form onSubmit={doLogin} className="space-y-3">
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  type="email"
                  placeholder="Email address"
                  className="h-11 rounded-full pl-10"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                />
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  type="password"
                  placeholder="Password"
                  className="h-11 rounded-full pl-10"
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                />
              </div>
              {error && (
                <p className="text-[0.72rem] font-semibold text-destructive">{error}</p>
              )}
              <Button
                type="submit"
                disabled={busy}
                className="h-11 w-full rounded-full bg-primary font-bold text-primary-foreground shadow-[0_10px_22px_-10px_rgba(46,91,60,0.55)]"
              >
                {busy ? "Logging in…" : "Log in"}
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="signup" className="mt-4">
            <form onSubmit={doSignup} className="space-y-3">
              <div className="relative">
                <UserRound className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  placeholder="Full name"
                  className="h-11 rounded-full pl-10"
                  value={suName}
                  onChange={(e) => setSuName(e.target.value)}
                />
              </div>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  type="email"
                  placeholder="Email address"
                  className="h-11 rounded-full pl-10"
                  value={suEmail}
                  onChange={(e) => setSuEmail(e.target.value)}
                />
              </div>
              <div className="relative">
                <Phone className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  inputMode="numeric"
                  placeholder="Mobile (optional)"
                  className="h-11 rounded-full pl-10"
                  value={suPhone}
                  onChange={(e) => setSuPhone(e.target.value)}
                />
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  type="password"
                  placeholder="Password (min 6 characters)"
                  className="h-11 rounded-full pl-10"
                  value={suPass}
                  onChange={(e) => setSuPass(e.target.value)}
                />
              </div>
              {error && (
                <p className="text-[0.72rem] font-semibold text-destructive">{error}</p>
              )}
              <Button
                type="submit"
                disabled={busy}
                className="btn-sheen h-11 w-full rounded-full bg-primary text-primary-foreground shadow-[0_10px_24px_-8px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:-translate-y-0.5 hover:bg-leaf-dark hover:shadow-[0_14px_30px_-8px_rgba(46,91,60,0.65),inset_0_-2px_0_rgba(0,0,0,0.22)] active:translate-y-0 font-bold"
              >
                {busy ? "Creating…" : "Create my account"}
              </Button>
            </form>
          </TabsContent>
        </Tabs>

        <p className="text-center text-[0.66rem] leading-relaxed text-muted-foreground">
          {process.env.NEXT_PUBLIC_BACKEND === "1"
            ? "Secure account — password protected, orders and reviews stay linked to your email."
            : "Your account lives on this device — enough for a demo storefront with no server. Connect it to a real backend anytime."}
        </p>
      </DialogContent>
    </Dialog>
  );
}
