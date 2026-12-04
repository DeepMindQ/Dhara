"use client";

import * as React from "react";
import { Header } from "./header";
import { Hero } from "./hero";
import { TrustStrip } from "./trust-strip";
import { Shop } from "./shop";
import { Method } from "./method";
import { Bundles } from "./bundles";
import { Compare } from "./compare";
import { Testimonials } from "./testimonials";
import { Story } from "./story";
import { Purity } from "./purity";
import { Sources } from "./sources";
import { Ticker } from "./ticker";
import { Faq } from "./faq";
import { WhatsAppFab } from "./whatsapp-fab";
import { Footer } from "./footer";
import { CartDrawer } from "./cart-drawer";
import { CheckoutDialog } from "./checkout";
import { ProductDialog } from "./product-dialog";
import { AuthDialog } from "./auth-dialog";
import { AccountDrawer } from "./account-drawer";
import { useProductStore } from "@/lib/product-store";
import type { Product } from "@/lib/types";

export function Storefront({ products }: { products: Product[] }) {
  const [checkoutOpen, setCheckoutOpen] = React.useState(false);
  const hydrate = useProductStore((s) => s.hydrate);

  React.useEffect(() => {
    hydrate(products);
  }, [products, hydrate]);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <Hero />
        <Bundles />
        <TrustStrip />
        <Shop products={products} />
        <Method />
        <Compare />
        <Testimonials />
        <Story />
        <Purity />
        <Sources />
        <Faq />
        <Ticker />
      </main>
      <Footer />
      <WhatsAppFab />
      <CartDrawer onCheckout={() => setCheckoutOpen(true)} />
      <CheckoutDialog open={checkoutOpen} onOpenChange={setCheckoutOpen} />
      <ProductDialog />
      <AuthDialog />
      <AccountDrawer />
    </div>
  );
}
