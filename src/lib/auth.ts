"use client";
// Accounts: two operating modes.
// - Server mode (NEXT_PUBLIC_BACKEND=1): real accounts — scrypt hashes,
//   httpOnly cookie sessions, orders and reviews tied to the account.
// - Static export (GitHub Pages): the storefront has no backend, so
//   account operations are disabled in the public preview.
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type User = {
  name: string;
  email: string;
  phone?: string;
  secret?: string; // only stored in local (static) mode
  role?: "CUSTOMER" | "ADMIN";
  joinedAt: string;
};

export const BACKEND_ON =
  process.env.NEXT_PUBLIC_BACKEND === "1";

type AuthResult = { ok: boolean; error?: string; needsVerification?: boolean; devCode?: string;retryAfterSeconds?:number };

type AuthState = {
  user: User | null;
  /** Create an account (and log in). In server mode an OTP is issued. */
  signup: (name: string, email: string, secret: string, phone?: string) => Promise<AuthResult>;
  login: (email: string, secret: string) => Promise<AuthResult>;
  logout: () => void;
  /** Re-sync with the server session (server mode only). */
  refresh: () => Promise<void>;
  /** OTP verification (signup) — completes registration. */
  verifyOtp: (email: string, code: string) => Promise<AuthResult>;
  resendOtp: (email: string) => Promise<AuthResult>;
  /** Password reset via OTP code. */
  forgotPassword: (email: string) => Promise<AuthResult>;
  resetPassword: (email: string, code: string, password: string) => Promise<AuthResult>;
  changePassword: (current: string, password: string) => Promise<AuthResult>;
  /** True once the server backend is available. */
};

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,

      signup: async (name, email, secret, phone) => {
        const clean = {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone?.trim(),
        };

        if (BACKEND_ON) {
          try {
            const res = await fetch("/api/auth/register", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ ...clean, password: secret }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return { ok: false, error: data.error ?? "Could not create the account" };
            if (data.needsVerification)
              return { ok: true, devCode: data.devCode, needsVerification: true };
            set({
              user: {
                name: data.user.name,
                email: data.user.email,
                phone: data.user.phone ?? undefined,
                role: data.user.role ?? "CUSTOMER",
                joinedAt: new Date().toISOString(),
              },
            });
            return { ok: true };
          } catch {
            return { ok: false, error: "Server unreachable — please try again" };
          }
        }

        return { ok: false, error: "Accounts are unavailable on the public preview" };
      },

      login: async (email, secret) => {
        const cleanEmail = email.trim().toLowerCase();

        if (BACKEND_ON) {
          try {
            const res = await fetch("/api/auth/login", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ email: cleanEmail, password: secret }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok)
              return {
                ok: false,
                error: data.error ?? "Wrong email or password",
                needsVerification: data.needsVerification,
              };
            set({
              user: {
                name: data.user.name,
                email: data.user.email,
                phone: data.user.phone ?? undefined,
                role: data.user.role ?? "CUSTOMER",
                joinedAt: data.user.joinedAt ?? new Date().toISOString(),
              },
            });
            return { ok: true };
          } catch {
            return { ok: false, error: "Server unreachable — please try again" };
          }
        }

        return { ok: false, error: "Accounts are unavailable on the public preview" };
      },

      logout: () => {
        if (BACKEND_ON) {
          fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        }
        set({ user: null });
      },

      verifyOtp: async (email, code) => {
        if (!BACKEND_ON) return { ok: false, error: "Accounts are unavailable on the public preview" };
        try {
          const res = await fetch("/api/auth/verify?action=verify", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email, code }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) return { ok: false, error: data.error ?? "Wrong code" };
          set({ user: { name: data.user.name, email: data.user.email, phone: data.user.phone ?? undefined, role: data.user.role ?? "CUSTOMER", joinedAt: data.user.joinedAt ?? new Date().toISOString() } });
          return { ok: true };
        } catch {
          return { ok: false, error: "Server unreachable" };
        }
      },

      resendOtp: async (email) => {
        if (!BACKEND_ON) return { ok: false, error: "Accounts are unavailable on the public preview" };
        const res = await fetch("/api/auth/verify?action=resend", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = await res.json().catch(() => ({}));
        return res.ok ? { ok: true, devCode: data.devCode } : { ok: false, error: data.error,retryAfterSeconds:data.retryAfterSeconds };
      },

      forgotPassword: async (email) => {
        if (!BACKEND_ON) return { ok: false, error: "Not available on the static site" };
        const res = await fetch("/api/auth/verify?action=forgot", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = await res.json().catch(() => ({}));
        return res.ok ? { ok: true, devCode: data.devCode } : { ok: false, error: data.error };
      },

      resetPassword: async (email, code, password) => {
        if (!BACKEND_ON) return { ok: false, error: "Not available on the static site" };
        const res = await fetch("/api/auth/verify?action=reset", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, code, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: data.error ?? "Reset failed" };
        set({ user: { name: data.user.name, email: data.user.email, phone: data.user.phone ?? undefined, role: data.user.role ?? "CUSTOMER", joinedAt: data.user.joinedAt ?? new Date().toISOString() } });
        return { ok: true };
      },

      changePassword: async (current, password) => {
        if (!BACKEND_ON) return { ok: false, error: "Not available on the static site" };
        const res = await fetch("/api/auth/verify?action=change-password", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ current, password }),
        });
        const data = await res.json().catch(() => ({}));
        return res.ok ? { ok: true } : { ok: false, error: data.error ?? "Could not change the password" };
      },

      refresh: async () => {
        if (!BACKEND_ON) return;
        try {
          const res = await fetch("/api/auth/me");
          if (!res.ok) {
            // session expired/gone — drop the cached profile unless a local
            // account holds it (static fallback never runs here)
            if (get().user) set({ user: null });
            return;
          }
          const data = await res.json();
          set({
            user: {
              name: data.user.name,
              email: data.user.email,
              phone: data.user.phone ?? undefined,
              role: data.user.role ?? "CUSTOMER",
              joinedAt: data.user.joinedAt ?? new Date().toISOString(),
            },
          });
        } catch {
          /* offline — keep cached profile */
        }
      },
    }),
    {
      name: "dhara-user",
      partialize: (s) => ({ user: process.env.NEXT_PUBLIC_BACKEND === "1" ? s.user : null }) as AuthState,
      merge: (persisted, current) => process.env.NEXT_PUBLIC_BACKEND === "1" ? { ...current, ...(persisted as Partial<AuthState>) } : { ...current, user: null },
    }
  )
);

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "G";
