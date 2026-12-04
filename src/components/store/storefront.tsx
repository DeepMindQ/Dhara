"use client";

import * as React from "react";
import {AnalyticsConsent} from "./analytics-consent";
import {trackCommerce} from "@/lib/analytics-client";
import {useCart} from "@/lib/cart";
import {PREVIEW_STORE,type PublicStore} from "@/lib/public-store";
import type {PublicCampaign} from "@/lib/store-content";
import { Header } from "./header";
import { Hero } from "./hero";
import { TrustStrip } from "./trust-strip";
import { Shop } from "./shop";
import { Method } from "./method";
import {CommercialBundles} from "./commercial-bundles";
import type {PublicBundle} from "@/lib/server/bundle-commerce";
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
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useUI } from "@/lib/ui";
const PREVIEW = process.env.NEXT_PUBLIC_BACKEND !== "1";

export function Storefront({ products,analyticsId="",info=PREVIEW_STORE,content,bundles=[] }: { products: Product[];analyticsId?:string;info?:PublicStore;content?:{announcement:string;heroTitle:string;heroDescription:string;campaign:PublicCampaign|null};bundles?:PublicBundle[] }) {
  const [checkoutOpen, setCheckoutOpen] = React.useState(false);
  const hydrate = useProductStore((s) => s.hydrate);
  const authOpen = useUI(s => s.authOpen);
  const accountOpen = useUI(s => s.accountOpen);
  const setAuthOpen = useUI(s => s.setAuthOpen);
  const setAccountOpen = useUI(s => s.setAccountOpen);

  React.useEffect(() => {
    hydrate(products);
  }, [products, hydrate]);

  return (
    <div className="flex min-h-screen flex-col">
      <Header announcement={content?.announcement} hasBundles={bundles.length>0}/>
      <main className="flex-1">
        <Hero info={info} title={content?.heroTitle} description={content?.heroDescription}/>
        {content?.campaign&&<section aria-label="Current promotion" className="mx-auto my-4 max-w-7xl rounded-xl border border-leaf/30 bg-accent p-5"><h2 className="text-xl font-semibold">{content.campaign.title}</h2><p className="mt-2">{content.campaign.description}</p><p className="mt-2 text-sm">Use coupon <strong className="font-mono">{content.campaign.code}</strong> at checkout. Eligibility and limits apply.</p><a href="#shop" className="mt-2 inline-block underline">Shop now</a></section>}
        {PREVIEW?<Bundles />:<CommercialBundles bundles={bundles}/>}
        <TrustStrip deliveryNote={info.deliveryNote}/>
        {!products.length&&<p className="mx-auto max-w-4xl px-6 py-8 text-center">Our catalogue is currently unavailable. Please check again later.</p>}
        <Shop products={products} />
        <Method />
        <Compare />
        {PREVIEW&&<Testimonials />}
        <Story />
        <Purity />
        <Sources />
        <Faq info={info}/>
        <Ticker />
      </main>
      <AnalyticsConsent id={analyticsId}/>
      <Footer info={info}/>
      <WhatsAppFab number={info.whatsapp}/>
      <CartDrawer onCheckout={() => {trackCommerce("begin_checkout",useCart.getState().items.map(i=>({item_id:i.productId+":"+i.packId,price:i.unitPrice,quantity:i.qty})));setCheckoutOpen(true);}} />
      <ProductDialog />
      {PREVIEW ? (
        <Dialog open={checkoutOpen || authOpen || accountOpen} onOpenChange={(open) => {
          if (!open) { setCheckoutOpen(false); setAuthOpen(false); setAccountOpen(false); }
        }}>
          <DialogContent>
            <DialogTitle>Storefront preview</DialogTitle>
            <DialogDescription>Explore the catalogue and basket. Customer accounts, order placement and payments will be available on the commercial server. Do not enter real personal or payment details on this preview.</DialogDescription>
          </DialogContent>
        </Dialog>
      ) : <>
        <CheckoutDialog open={checkoutOpen} onOpenChange={setCheckoutOpen} supportPhone={info.phone}/>
        <AuthDialog />
        <AccountDrawer />
      </>}
    </div>
  );
}
