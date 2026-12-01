"use client";
import { create } from "zustand";

// Which product's quick-view dialog is open (slug), if any.
type UIState = {
  productSlug: string | null;
  authOpen: boolean;
  accountOpen: boolean;
  openProduct: (slug: string) => void;
  closeProduct: () => void;
  setAuthOpen: (open: boolean) => void;
  setAccountOpen: (open: boolean) => void;
};

export const useUI = create<UIState>()((set) => ({
  productSlug: null,
  authOpen: false,
  accountOpen: false,
  openProduct: (slug) => set({ productSlug: slug }),
  closeProduct: () => set({ productSlug: null }),
  setAuthOpen: (authOpen) => set({ authOpen }),
  setAccountOpen: (accountOpen) => set({ accountOpen }),
}));
