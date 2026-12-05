"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CartItem, Pack, Product } from "@/lib/types";

type CartState = {
  items: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  add: (product: Product, pack: Pack, qty?: number) => boolean;
  addBundle:(bundle:{id:string;name:string;image:string;price:number;available?:number})=>boolean;
  acceptPrice:(key:string,unitPrice:number,maxQty:number)=>void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  restoreRemoved:(item:CartItem)=>boolean;
  clear: () => void;
};

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      cartOpen: false,
      setCartOpen: (open) => set({ cartOpen: open }),
      add: (product, pack, qty = 1) => {
        let added=false;
        if(!Number.isSafeInteger(qty)||qty<=0)return false;
        const maxQty=pack.stock===undefined?20:Math.max(0,Math.min(20,Math.floor(pack.stock)));
        if(!Number.isFinite(maxQty)||maxQty<=0)return false;
        set((state) => {
          const key = `${product.id}:${pack.id}`;
          const existing = state.items.find((i) => i.key === key);
          if (existing) {
            if(existing.qty+qty>maxQty)return state;
            added=true;
            return {
              items: state.items.map((i) =>
                i.key === key ? { ...i, unitPrice:pack.price, maxQty, qty: Math.min(maxQty,i.qty + qty) } : i
              ),
            };
          }
          if(qty>maxQty||state.items.length>=30)return state;
          added=true;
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
                qty:Math.min(maxQty,qty),
                maxQty,
              },
            ],
          };
        });
        return added;
      },
      addBundle:b=>{let added=false;const maxQty=Math.min(20,Math.max(0,Math.floor(b.available??0)));if(!Number.isFinite(maxQty)||maxQty<1)return false;set(state=>{const key="bundle:"+b.id,existing=state.items.find(i=>i.key===key);if((existing?.qty??0)>=maxQty||(!existing&&state.items.length>=30))return state;added=true;const item:CartItem={key,productId:key,slug:"",name:b.name,image:b.image,packId:"bundle",packLabel:"Bundle pack",packSub:"Component products",unitPrice:b.price,qty:(existing?.qty??0)+1,maxQty};return {items:existing?state.items.map(i=>i.key===key?item:i):[...state.items,item],cartOpen:true};});return added;},
      acceptPrice:(key,unitPrice,maxQty)=>{if(!Number.isFinite(unitPrice)||unitPrice<=0||!Number.isSafeInteger(maxQty)||maxQty<0)return;set(state=>({items:state.items.map(i=>i.key===key?{...i,unitPrice,maxQty}:i)}));},
      setQty: (key, qty) => {
        if(!Number.isSafeInteger(qty))return;
        set((state) => ({
          items:
            qty <= 0
              ? state.items.filter((i) => i.key !== key)
              : state.items.map((i) =>
                  i.key === key ? { ...i, qty: Math.max(1,Math.min(qty,i.maxQty??20)) } : i
                ),
        }));},
      remove: (key) =>
        set((state) => ({ items: state.items.filter((i) => i.key !== key) })),
      // Undo restores only an absent line. Never overwrite a newer selection or
      // bypass the subsequent server basket check for price and availability.
      restoreRemoved:item=>{let restored=false;if(!Number.isSafeInteger(item.qty)||item.qty<1||item.qty>20||item.qty>(item.maxQty??20)||!Number.isFinite(item.unitPrice)||item.unitPrice<=0)return false;set(state=>{if(state.items.length>=30||state.items.some(i=>i.key===item.key))return state;restored=true;return {items:[...state.items,{...item}]};});return restored;},
      clear: () => set({ items: [] }),
    }),
    { name: "dhara-cart", partialize: (s) => ({ items: s.items }) }
  )
);

export const cartSubtotal = (items: CartItem[]) =>
  items.reduce((sum, i) => sum + Math.round(i.unitPrice*100)*i.qty, 0)/100;

export const cartCount = (items: CartItem[]) =>
  items.reduce((sum, i) => sum + i.qty, 0);
