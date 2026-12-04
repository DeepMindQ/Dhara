"use client";
// Monthly subscriptions ("Subscribe & Save 10%") — stored locally on this
// device, managed from the account drawer. Next-delivery dates are computed
// client-side; a real backend can sync them later.
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CatalogItem, Pack } from "./catalog";
import type { Product } from "./types";

export type Frequency = "monthly" | "bimonthly";

export type Subscription = {
  id: string;
  slug: string;
  name: string;
  image: string;
  packId: string;
  packLabel: string;
  qty: number;
  frequency: Frequency;
  unitPrice: number; // discounted (10% off) per delivery
  basePrice: number;
  nextDelivery: string; // ISO date
  status: "active" | "paused";
  createdAt: string;
};

const SUB_DISCOUNT = 0.1;
const daysFor = (f: Frequency) => (f === "monthly" ? 30 : 60);

type SubsState = {
  subs: Subscription[];
  subscribe: (item: CatalogItem | Product, pack: Pack, qty: number, frequency: Frequency) => Subscription;
  pause: (id: string) => void;
  resume: (id: string) => void;
  cancel: (id: string) => void;
};

export const useSubs = create<SubsState>()(
  persist(
    (set) => ({
      subs: [],
      subscribe: (item, pack, qty, frequency) => {
        const sub: Subscription = {
          id: `SUB-${Date.now().toString(36).toUpperCase().slice(-5)}`,
          slug: item.slug,
          name: item.name,
          image: item.image,
          packId: pack.id,
          packLabel: pack.label,
          qty,
          frequency,
          unitPrice: Math.round(pack.price * (1 - SUB_DISCOUNT)),
          basePrice: pack.price,
          nextDelivery: new Date(
            Date.now() + daysFor(frequency) * 86400000
          ).toISOString(),
          status: "active",
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ subs: [sub, ...s.subs] }));
        return sub;
      },
      pause: (id) =>
        set((s) => ({
          subs: s.subs.map((x) =>
            x.id === id ? { ...x, status: "paused" as const } : x
          ),
        })),
      resume: (id) =>
        set((s) => ({
          subs: s.subs.map((x) =>
            x.id === id ? { ...x, status: "active" as const } : x
          ),
        })),
      cancel: (id) => set((s) => ({ subs: s.subs.filter((x) => x.id !== id) })),
    }),
    { name: "dhara-subscriptions" }
  )
);

export const SUB_DISCOUNT_PCT = 10;
export const subIntervalLabel = (f: Frequency) =>
  f === "monthly" ? "Every 30 days" : "Every 60 days";
export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
