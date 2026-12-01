"use client";
// Demo-grade local account: the storefront is a static site on GitHub Pages
// (no backend), so accounts live in this browser's localStorage. A real
// backend can take over later without changing the UI.
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type User = {
  name: string;
  email: string;
  phone?: string;
  secret: string; // simple obfuscation — not real security
  joinedAt: string;
};

type AuthState = {
  user: User | null;
  signup: (name: string, email: string, secret: string, phone?: string) => boolean;
  login: (email: string, secret: string) => boolean;
  logout: () => void;
};

const key = (email: string) => `dhara-account:${email.toLowerCase().trim()}`;

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      signup: (name, email, secret, phone) => {
        const id = key(email);
        if (localStorage.getItem(id)) return false; // account exists
        const user: User = {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone?.trim(),
          secret: btoa(secret),
          joinedAt: new Date().toISOString(),
        };
        localStorage.setItem(id, JSON.stringify(user));
        set({ user });
        return true;
      },
      login: (email, secret) => {
        const raw = localStorage.getItem(key(email));
        if (!raw) return false;
        try {
          const user = JSON.parse(raw) as User;
          if (user.secret !== btoa(secret)) return false;
          set({ user });
          return true;
        } catch {
          return false;
        }
      },
      logout: () => set({ user: null }),
    }),
    { name: "dhara-user" }
  )
);

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "G";
