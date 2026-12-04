"use client";

import * as React from "react";
import { toast } from "sonner";
import { Minus, Plus, Trash2, Leaf, ShoppingBasket, ArrowRight } from "lucide-react";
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

export function CartDrawer({ onCheckout }: { onCheckout: () => void }) {
  const items = useCart((s) => s.items);
  const open = useCart((s) => s.cartOpen);
  const setOpen = useCart((s) => s.setCartOpen);
  const setQty = useCart((s) => s.setQty);
  const remove = useCart((s) => s.remove);
  const clear = useCart((s) => s.clear);

  const subtotal = cartSubtotal(items);
  const {config}=useCheckoutConfig(open);
  const shipping=config?configuredShipping(subtotal,config):0;
  const remainingForFree=config?Math.max(0,config.freeShippingThreshold-subtotal):0;
  const progress=config?config.freeShippingThreshold===0?100:Math.min(100,subtotal/config.freeShippingThreshold*100):0;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-md">
        <SheetHeader className="pb-3">
          <SheetTitle className="flex items-center gap-2 font-display text-lg text-forest">
            <ShoppingBasket className="h-5 w-5 text-leaf-dark" aria-hidden="true" />
            Your basket
          </SheetTitle>
          <SheetDescription className="text-xs">
            {items.length === 0
              ? "Nothing here yet — the shelf is full though."
              : `${items.reduce((s, i) => s + i.qty, 0)} item(s) from the harvest`}
          </SheetDescription>
        </SheetHeader>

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
                Golden oils, bilona ghee, raw honey — all waiting one tap away.
              </p>
              <Button
                onClick={() => setOpen(false)}
                variant="outline"
                className="mt-1 rounded-full border-leaf/40 text-leaf-dark hover:bg-secondary"
              >
                Continue shopping
              </Button>
            </div>
          ) : (
            <ul className="flex flex-col gap-4">
              {items.map((item) => (
                <li
                  key={item.key}
                  className="flex gap-3 rounded-xl border border-border/60 bg-card p-2.5"
                >
                  {/* product thumbnail */}
                  <img
                    src={asset(item.image)}
                    alt={item.name}
                    className="h-20 w-20 shrink-0 rounded-lg object-cover"
                    loading="lazy"
                  />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-forest">
                          {item.name}
                        </p>
                        <p className="text-[0.7rem] font-medium text-muted-foreground">
                          {item.packLabel} · {formatINR(item.unitPrice)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          remove(item.key);
                          toast.info(`${item.name} removed from basket`);
                        }}
                        aria-label={`Remove ${item.name} ${item.packLabel}`}
                        className="rounded-md p-1 text-muted-foreground/70 transition-colors hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="mt-auto flex items-center justify-between pt-2">
                      <div className="flex items-center rounded-full border border-border bg-background">
                        <button
                          type="button"
                          onClick={() => setQty(item.key, item.qty - 1)}
                          aria-label={`Decrease quantity of ${item.name}`}
                          className="flex h-7 w-7 items-center justify-center text-muted-foreground transition-colors hover:text-leaf-dark"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="w-8 text-center text-sm font-semibold tabular-nums text-forest">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          disabled={item.qty>=(item.maxQty??20)}
                          onClick={() => setQty(item.key, item.qty + 1)}
                          aria-label={`Increase quantity of ${item.name}`}
                          className="flex h-7 w-7 items-center justify-center text-muted-foreground transition-colors hover:text-leaf-dark"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="text-sm font-bold text-forest">
                        {formatINR(item.unitPrice * item.qty)}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <SheetFooter className="gap-3 border-t border-border/70 bg-background px-4 py-4 sm:flex-col sm:space-x-0">
            <div className="w-full space-y-1.5 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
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
                <span>Total</span>
                <span className="tabular-nums">{config?formatINR(subtotal + shipping):"Pending delivery fee"}</span>
              </div>
            </div>
            <div className="flex w-full gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  clear();
                  toast.info("Basket cleared");
                }}
                className="rounded-full border-border text-muted-foreground hover:text-destructive hover:border-destructive/40"
              >
                Clear
              </Button>
              <Button
                onClick={() => {
                  setOpen(false);
                  onCheckout();
                }}
                className="flex-1 gap-1.5 rounded-full bg-primary font-bold text-primary-foreground shadow-[0_10px_24px_-10px_rgba(46,91,60,0.55)] transition-all hover:shadow-[0_12px_28px_-10px_rgba(46,91,60,0.65)]"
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
