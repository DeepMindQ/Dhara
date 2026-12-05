"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Minus, Plus, Trash2, Leaf, ShoppingBasket, ArrowRight, Undo2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import { asset } from "@/lib/asset";
import { useCart, cartSubtotal } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import {configuredShipping,useCheckoutConfig} from "@/lib/checkout-config";
import {useBasketEvidence} from "@/lib/basket-evidence-client";
import {useProductStore} from "@/lib/product-store";
import {basketPairings} from "@/lib/basket-pairings";
import {trackCommerce} from "@/lib/analytics-client";
import type {CartItem} from "@/lib/types";

export function CartDrawer({ onCheckout }: { onCheckout: () => void }) {
  const items = useCart((s) => s.items);
  const open = useCart((s) => s.cartOpen);
  const setOpen = useCart((s) => s.setCartOpen);
  const setQty = useCart((s) => s.setQty);
  const remove = useCart((s) => s.remove);
  const clear = useCart((s) => s.clear);
  const restore=useCart(s=>s.restoreRemoved),add=useCart(s=>s.add),products=useProductStore(s=>s.items);
  const [removed,setRemoved]=React.useState<CartItem|null>(null);
  const [failedImages,setFailedImages]=React.useState<string[]>([]);
  const pairings=React.useMemo(()=>basketPairings(products,items,process.env.NEXT_PUBLIC_BACKEND==="1"),[products,items]);
  const close=(value:boolean)=>{if(!value)setRemoved(null);setOpen(value);};
  const acceptPrice=useCart(s=>s.acceptPrice),evidence=useBasketEvidence(open,items);

  const subtotal = cartSubtotal(items);
  const {config}=useCheckoutConfig(open);
  const shipping=config?configuredShipping(subtotal,config):0;
  const remainingForFree=config?Math.max(0,config.freeShippingThreshold-subtotal):0;
  const progress=config?config.freeShippingThreshold===0?100:Math.min(100,subtotal/config.freeShippingThreshold*100):0;

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-lg">
        <SheetHeader className="pb-3">
          <SheetTitle className="flex items-center gap-2 font-display text-lg text-forest">
            <ShoppingBasket className="h-5 w-5 text-leaf-dark" aria-hidden="true" />
            Your basket
          </SheetTitle>
          <SheetDescription className="text-xs">
            {items.length === 0
              ? "Explore our collections to find your preferred packs."
              : `${items.reduce((s, i) => s + i.qty, 0)} item(s) from the harvest`}
          </SheetDescription>
        </SheetHeader>

        {removed&&<div className="flex items-center justify-between gap-3 border-b bg-accent px-4 py-2 text-sm"><p role="status" className="min-w-0 break-words">{removed.name} removed</p><Button variant="outline" className="min-h-11 shrink-0 rounded-full" onClick={()=>{if(restore(removed)){setRemoved(null);toast.success("Item restored. Checking current price and stock.");}else{setRemoved(null);toast.info("This item cannot be restored. Please select it again from the catalogue.");}}}><Undo2 className="h-4 w-4" aria-hidden="true"/>Undo removal</Button></div>}
        {items.length > 0 && config && (
          <div className="border-y border-border/70 bg-accent/35 px-4 py-3">
            {remainingForFree > 0 ? (
              <p className="text-xs font-semibold text-forest">
                Add {formatINR(remainingForFree)} more for free delivery
              </p>
            ) : (
              <p className="flex items-center gap-1 text-xs font-bold text-leaf-dark">
                <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
                Free delivery unlocked
              </p>
            )}
            <Progress
              value={progress}
              className="mt-2 h-2 bg-sand [&>div]:bg-gradient-to-r [&>div]:from-leaf-dark [&>div]:to-leaf"
              aria-label="Progress towards free shipping"
            />

          </div>
        )}

        {items.length>0&&<div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs" role="status"><span>{evidence.error?"Basket verification unavailable":!evidence.ready?"Checking current prices and stock…":evidence.blocked?"Review basket changes before checkout":"Prices and stock checked · final validation at checkout"}</span><Button type="button" size="sm" variant="outline" onClick={evidence.refresh}>Refresh basket</Button></div>}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 py-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-secondary">
                <ShoppingBasket className="h-7 w-7 text-leaf-dark" aria-hidden="true" />
              </div>
              <p className="font-display text-lg font-semibold text-forest">
                Your basket is empty
              </p>
              <p className="max-w-[26ch] text-xs leading-relaxed text-muted-foreground">
                Browse the catalogue and choose a product to get started.
              </p>
              <Button
                onClick={() => close(false)}
                variant="outline"
                className="mt-1 rounded-full border-leaf/40 text-leaf-dark hover:bg-secondary"
              >
                Continue shopping
              </Button>
            </div>
          ) : (
            <ul className="flex flex-col gap-4">
              {items.map((item) => {const live=evidence.lines.find(l=>l.key===item.key);return (
                <li
                  key={item.key}
                  className="flex gap-3 rounded-xl border border-border/60 bg-card p-2.5"
                >
                  {/* product thumbnail */}
                  {item.image&&!failedImages.includes(item.image)?<img src={asset(item.image)} alt="" width={80} height={80} className="h-20 w-20 shrink-0 rounded-lg bg-sand object-contain" loading="lazy" onError={()=>setFailedImages(old=>[...old,item.image])}/>:<span className="grid h-20 w-20 shrink-0 place-items-center rounded-lg bg-sand"><ShoppingBasket className="h-6 w-6 text-muted-foreground" aria-hidden="true"/></span>}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-forest">
                          {item.slug?<Link onClick={()=>close(false)} href={"/products/"+encodeURIComponent(item.slug)+"?pack="+encodeURIComponent(item.packId)} className="underline-offset-4 hover:underline">{item.name}</Link>:item.name}
                        </p>
                        <p className="text-[0.7rem] font-medium text-muted-foreground">
                          {item.packLabel} · {formatINR(item.unitPrice)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRemoved(item);remove(item.key);
                          toast.info(`${item.name} removed from basket`);
                        }}
                        aria-label={`Remove ${item.name} ${item.packLabel}`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    {live?.reason&&<p className="mt-2 text-xs font-medium text-destructive" role="alert">{live.reason}</p>}
                    {live?.price!==null&&live?.price!==undefined&&live.price!==item.unitPrice&&<div className="mt-2 rounded-lg border bg-background p-2 text-xs"><p>Updated price: {formatINR(live.price)}</p><Button size="sm" variant="outline" onClick={()=>acceptPrice(item.key,live.price!,live.maxQty)}>Accept current price</Button></div>}
                    {live&&live.maxQty>0&&live.maxQty<item.qty&&<Button size="sm" variant="outline" className="mt-2" onClick={()=>{if(live.price!==null&&live.price===item.unitPrice)acceptPrice(item.key,item.unitPrice,live.maxQty);setQty(item.key,live.maxQty);}}>Reduce to {live.maxQty}</Button>}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
                      <div className="flex items-center rounded-full border border-border bg-background">
                        <button
                          type="button"
                          onClick={() => {if(item.qty===1)setRemoved(item);setQty(item.key, item.qty - 1);}}
                          aria-label={`Decrease quantity of ${item.name}`}
                          className="flex h-11 w-11 items-center justify-center text-muted-foreground transition-colors hover:text-leaf-dark"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="w-8 text-center text-sm font-semibold tabular-nums text-forest">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          disabled={!evidence.ready||item.qty>=(live?.maxQty??item.maxQty??20)||(live?.price!=null&&live.price!==item.unitPrice)}
                          onClick={() => {if(live?.price===item.unitPrice)acceptPrice(item.key,item.unitPrice,live.maxQty);setQty(item.key,item.qty+1);}}
                          aria-label={`Increase quantity of ${item.name}`}
                          className="flex h-11 w-11 items-center justify-center text-muted-foreground transition-colors hover:text-leaf-dark"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="text-sm font-bold text-forest">
                        {formatINR(Math.round(item.unitPrice*100)*item.qty/100)}
                      </p>
                    </div>
                  </div>
                </li>
              );})}
            </ul>
          )}
          {items.length>0&&pairings.length>0&&<section aria-label="Suggested basket pairings" className="mt-5 rounded-xl border border-gold/30 bg-background p-3"><h3 className="font-display text-base font-semibold text-forest">Complete your collection</h3><p className="mt-1 text-xs text-muted-foreground">Suggested from our curated collections, not purchase-history claims.</p><ul className="mt-3 space-y-2">{pairings.map(({product,pack,collection})=><li key={product.id} className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2">{product.image&&<img src={asset(product.image)} alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-md bg-sand object-contain" loading="lazy"/>}<div className="min-w-[100px] flex-1"><p className="break-words text-sm font-semibold">{product.name}</p><p className="text-xs text-muted-foreground">{pack.label} · {formatINR(pack.price)}</p><p className="text-[10px] text-muted-foreground">{collection}</p></div><Button variant="outline" className="min-h-11 rounded-full" aria-label={"Add suggested "+product.name+" to basket"} onClick={()=>{if(add(product,pack,1)){trackCommerce("add_to_cart",[{item_id:product.id+":"+pack.id,price:pack.price,quantity:1}]);toast.success(product.name+" added to basket");}else toast.info("Basket quantity limit reached");}}><Plus className="h-4 w-4" aria-hidden="true"/>Add</Button></li>)}</ul></section>}
        </div>

        {items.length > 0 && (
          <SheetFooter className="gap-3 border-t border-border/70 bg-background px-4 py-4 sm:flex-col sm:space-x-0">
            <div className="w-full space-y-1.5 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Merchandise subtotal</span>
                <span className="font-medium text-foreground tabular-nums">
                  {formatINR(subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Delivery</span>
                <span className="font-medium text-foreground tabular-nums">
                  {!config?"Calculated at checkout":shipping === 0 ? "Free" : formatINR(shipping)}
                </span>
              </div>
              <Separator className="my-2" />
              <div className="flex justify-between text-base font-bold text-forest">
                <span>Estimated total</span>
                <span className="tabular-nums">{config?formatINR(subtotal + shipping):"Pending delivery fee"}</span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Offers and coupons are checked at checkout. Bundle prices already include bundle savings.</p>
            <button type="button" onClick={()=>close(false)} className="min-h-11 rounded-lg border text-sm font-semibold text-leaf-dark">Continue shopping</button>
            <div className="flex w-full gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  if(window.confirm("Remove all products from your basket?")){setRemoved(null);clear();toast.info("Basket cleared");}
                }}
                className="min-h-11 rounded-full border-border text-muted-foreground hover:text-destructive hover:border-destructive/40"
              >
                Clear
              </Button>
              <Button
                disabled={evidence.blocked||!config}
                onClick={() => {
                  close(false);
                  onCheckout();
                }}
                className="min-h-12 flex-1 gap-1.5 rounded-full bg-primary font-bold text-primary-foreground shadow-[0_10px_24px_-10px_rgba(46,91,60,0.55)] transition-all hover:shadow-[0_12px_28px_-10px_rgba(46,91,60,0.65)]"
              >
                Checkout
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
