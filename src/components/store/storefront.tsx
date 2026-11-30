"use client";

import * as React from "react";
import { Header } from "./header";
import { Hero } from "./hero";
import { Shop } from "./shop";
import { Story } from "./story";
import { Sources } from "./sources";
import { Footer } from "./footer";
import { CartDrawer } from "./cart-drawer";
import { CheckoutDialog } from "./checkout";
import type { Product } from "@/lib/types";

export function Storefront({ products }: { products: Product[] }) {
  const [checkoutOpen, setCheckoutOpen] = React.useState(false);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <Hero />
        <Shop products={products} />
        <Story />
        <Sources />
      </main>
      <Footer />
      <CartDrawer onCheckout={() => setCheckoutOpen(true)} />
      <CheckoutDialog open={checkoutOpen} onOpenChange={setCheckoutOpen} />
    </div>
  );
}
