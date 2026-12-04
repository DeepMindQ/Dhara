"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CartItem, Pack, Product } from "@/lib/types";

type CartState = {
  items: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  add: (product: Product, pack: Pack, qty?: number) => void;
  addBundle:(bundle:{id:string;name:string;image:string;price:number;available?:number})=>void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
};

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      cartOpen: false,
      setCartOpen: (open) => set({ cartOpen: open }),
      add: (product, pack, qty = 1) =>
        set((state) => {
          const key = `${product.id}:${pack.id}`;
          const existing = state.items.find((i) => i.key === key);
          if (existing) {
            return {
              items: state.items.map((i) =>
                i.key === key ? { ...i, qty: Math.min(20,i.qty + qty) } : i
              ),
            };
          }
          return {
            items: [
              ...state.items,
              {
                key,
                productId: product.id,
                slug: product.slug,
                name: product.name,
                image: product.image,
                packId: pack.id,
                packLabel: pack.label,
                packSub: pack.sub,
                unitPrice: pack.price,
                qty,
              },
            ],
          };
        }),
      addBundle:b=>set({items:[{key:"bundle:"+b.id,productId:"bundle:"+b.id,slug:"",name:b.name,image:b.image,packId:"bundle",packLabel:"Bundle pack",packSub:"Component products",unitPrice:b.price,qty:1,maxQty:Math.min(20,Math.max(1,b.available??1))}],cartOpen:true}),
      setQty: (key, qty) =>
        set((state) => ({
          items:
            qty <= 0
              ? state.items.filter((i) => i.key !== key)
              : state.items.map((i) =>
                  i.key === key ? { ...i, qty: Math.min(qty, i.maxQty??20) } : i
                ),
        })),
      remove: (key) =>
        set((state) => ({ items: state.items.filter((i) => i.key !== key) })),
      clear: () => set({ items: [] }),
    }),
    { name: "dhara-cart", partialize: (s) => ({ items: s.items }) }
  )
);

export const cartSubtotal = (items: CartItem[]) =>
  items.reduce((sum, i) => sum + Math.round(i.unitPrice*100)*i.qty, 0)/100;

export const cartCount = (items: CartItem[]) =>
  items.reduce((sum, i) => sum + i.qty, 0);
