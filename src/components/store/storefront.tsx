"use client";

import * as React from "react";
import {AnalyticsConsent} from "./analytics-consent";
import {trackCommerce} from "@/lib/analytics-client";
import {useCart} from "@/lib/cart";
import {PREVIEW_STORE,type PublicStore} from "@/lib/public-store";
import type {PublicCampaign} from "@/lib/store-content";
import {mediaUrl,type WebsiteDocument,type Banner} from "@/lib/website-cms";
import { Header } from "./header";
import {MobileShoppingNav} from "./mobile-shopping-nav";
import {ProductActionsProvider} from "./product-actions";
import { Hero } from "./hero";
import { TrustStrip } from "./trust-strip";
import { Shop } from "./shop";
import {RecentlyViewed} from "./recently-viewed";
import { Method } from "./method";
import {CommercialBundles} from "./commercial-bundles";
import {curatedCollections} from "@/lib/curated-collections";
import type {PublicBundle} from "@/lib/server/bundle-commerce";
import { Bundles } from "./bundles";
import { Compare } from "./compare";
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

export function Storefront({ products,analyticsId="",firstParty=false,info=PREVIEW_STORE,content,bundles=[] }: { products: Product[];analyticsId?:string;firstParty?:boolean;info?:PublicStore;content?:{announcement:string;heroTitle:string;heroDescription:string;campaign:PublicCampaign|null;website?:Omit<WebsiteDocument,"core">};bundles?:PublicBundle[] }) {
  const [checkoutOpen, setCheckoutOpen] = React.useState(false);
  const hydrate = useProductStore((s) => s.hydrate);
  const authOpen = useUI(s => s.authOpen);
  const accountOpen = useUI(s => s.accountOpen);
  const setAuthOpen = useUI(s => s.setAuthOpen);
  const setAccountOpen = useUI(s => s.setAccountOpen);

  React.useEffect(() => {
    hydrate(products);
  }, [products, hydrate]);

  const website=content?.website;
  const hasShelf=PREVIEW||bundles.length>0||curatedCollections(products).length>0;
  const navigation=website?.navigation.filter(n=>n.id!=="bundles"||hasShelf).map(n=>({href:"#"+n.id,label:n.label}));
  const sectionEnabled=(id:string)=>!website||website.sections.some(s=>s.id===id&&s.enabled);
  const banners=website?.banners.filter(b=>b.href!=="#bundles"||hasShelf||!b.buttonLabel)??[];
  const sectionNodes:Record<string,React.ReactNode>={bundles:PREVIEW?<Bundles/>:<CommercialBundles bundles={bundles} products={products}/>,trust:<TrustStrip deliveryNote={info.deliveryNote}/>,shop:<>{!products.length&&<p className="mx-auto max-w-4xl px-6 py-8 text-center">Our catalogue is currently unavailable. Please check again later.</p>}<Shop products={products} whatsapp={info.whatsapp}/><RecentlyViewed products={products}/></>,method:<Method/>,compare:<Compare/>,story:<Story products={products}/>,purity:<Purity info={info}/>,sources:<Sources products={products}/>,faq:<Faq info={info}/>,ticker:<Ticker/>,editorial:null};
  return (
    <ProductActionsProvider products={products}><div className="dhara-mobile-storefront flex min-h-screen flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
      <Header announcement={content?.announcement} hasBundles={hasShelf&&sectionEnabled("bundles")} campaignTitle={content?.campaign?.title} navigation={navigation} deliveryNote={info.deliveryNote}/>
      <main id="main-content" tabIndex={-1} className="flex-1 scroll-mt-44">
        <Hero products={products} info={info} title={content?.heroTitle} description={content?.heroDescription} image={website?.heroImage} showStory={sectionEnabled("story")}/>
        {content?.campaign&&<section aria-label="Current promotion" className="mx-auto my-4 max-w-7xl rounded-xl border border-leaf/30 bg-accent p-5"><h2 className="text-xl font-semibold">{content.campaign.title}</h2><p className="mt-2">{content.campaign.description}</p><p className="mt-2 text-sm">Use coupon <strong className="font-mono">{content.campaign.code}</strong> at checkout. Eligibility and limits apply.</p><a href="#shop" className="mt-2 inline-block underline">Shop now</a></section>}
        {banners.length>0&&<section aria-label="Featured banners" className="mx-auto grid max-w-7xl gap-4 px-4 py-5 sm:grid-cols-2">{banners.map(b=><PublishedBanner key={b.id} banner={b}/>)}</section>}
        {website?website.sections.filter(s=>s.enabled&&(s.id!=="bundles"||hasShelf)).map(s=><React.Fragment key={s.id}>{s.id==="editorial"?<section id="editorial" className="mx-auto max-w-7xl scroll-mt-24 px-6 py-10"><h2 className="font-display text-3xl font-semibold text-forest">{s.heading}</h2><p className="mt-4 whitespace-pre-line leading-relaxed">{s.body}</p></section>:<>{(s.heading||s.body)&&<div className="mx-auto max-w-7xl px-6 pt-8">{s.heading&&<h2 className="font-display text-2xl font-semibold text-forest">{s.heading}</h2>}{s.body&&<p className="mt-2 whitespace-pre-line text-muted-foreground">{s.body}</p>}</div>}{sectionNodes[s.id]}</>}</React.Fragment>):<>{["bundles","trust","shop","method","compare"].map(id=><React.Fragment key={id}>{sectionNodes[id]}</React.Fragment>)}{["story","purity","sources","faq","ticker"].map(id=><React.Fragment key={id}>{sectionNodes[id]}</React.Fragment>)}</>}
        {Boolean(website?.gallery.length)&&<section aria-label="Image gallery" className="mx-auto max-w-7xl px-6 py-10"><h2 className="font-display text-3xl font-semibold">From our world</h2><div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4">{website!.gallery.map(g=><figure key={g.id}><img src={mediaUrl(g.image.mediaId)} alt={g.image.alt} className="aspect-[4/3] w-full rounded-lg object-cover" loading="lazy"/>{g.caption&&<figcaption className="mt-2 text-sm text-muted-foreground">{g.caption}</figcaption>}</figure>)}</div></section>}
      </main>
      <AnalyticsConsent id={analyticsId} firstParty={firstParty}/>
      <Footer info={info} navigation={navigation}/>
      <WhatsAppFab number={info.whatsapp} aboveMobileNav/>
      <MobileShoppingNav/>
      <CartDrawer onCheckout={() => {trackCommerce("begin_checkout",useCart.getState().items.map(i=>({item_id:i.productId+":"+i.packId,price:i.unitPrice,quantity:i.qty})));setCheckoutOpen(true);}} />
      <ProductDialog whatsapp={info.whatsapp}/>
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
    </div></ProductActionsProvider>
  );
}

function PublishedBanner({banner:b}:{banner:Banner}){const tones={forest:"bg-forest text-cream",cream:"bg-card text-forest",gold:"bg-gold/15 text-forest"};return <article className={"overflow-hidden rounded-xl border "+tones[b.tone]}>{b.image.mediaId&&<img src={mediaUrl(b.image.mediaId)} alt={b.image.alt} className="aspect-[3/1] w-full object-cover" loading="lazy"/>}<div className="space-y-3 p-5"><h2 className="font-display text-2xl font-semibold">{b.title}</h2><p className="whitespace-pre-line text-sm">{b.body}</p>{b.couponCode&&<p className="text-sm">Code <strong>{b.couponCode}</strong> · eligibility and limits apply</p>}{b.buttonLabel&&<a href={b.href} className="inline-block rounded border border-current px-4 py-2 text-sm font-semibold">{b.buttonLabel}</a>}</div></article>;}
