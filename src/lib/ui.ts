"use client";
import { create } from "zustand";

// Which product's quick-view dialog is open (slug), if any.
type UIState = {
  productSlug: string | null;
  preferredPackId: string | null;
  recentSlugs: string[];
  recordViewed: (slug:string)=>void;
  clearRecent:()=>void;
  authOpen: boolean;
  accountOpen: boolean;
  openProduct: (slug: string,packId?:string) => void;
  closeProduct: () => void;
  setAuthOpen: (open: boolean) => void;
  setAccountOpen: (open: boolean) => void;
};

export const useUI = create<UIState>()((set) => ({
  productSlug: null,
  preferredPackId:null,
  recentSlugs:[],
  recordViewed:slug=>set(s=>({recentSlugs:[slug,...s.recentSlugs.filter(x=>x!==slug)].slice(0,8)})),
  clearRecent:()=>set({recentSlugs:[]}),
  authOpen: false,
  accountOpen: false,
  openProduct: (slug,packId) => set(s=>({productSlug:slug,preferredPackId:packId??null,recentSlugs:[slug,...s.recentSlugs.filter(x=>x!==slug)].slice(0,8)})),
  closeProduct: () => set({ productSlug: null,preferredPackId:null }),
  setAuthOpen: (authOpen) => set({ authOpen }),
  setAccountOpen: (accountOpen) => set({ accountOpen }),
}));
