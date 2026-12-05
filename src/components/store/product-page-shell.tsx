"use client";
import * as React from "react";
import {ProductActionsProvider} from "./product-actions";
import {Header} from "./header";
import {Footer} from "./footer";
import {WhatsAppFab} from "./whatsapp-fab";
import {CartDrawer} from "./cart-drawer";
import {CheckoutDialog} from "./checkout";
import {AuthDialog} from "./auth-dialog";
import {AccountDrawer} from "./account-drawer";
import {ProductDialog} from "./product-dialog";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {useProductStore} from "@/lib/product-store";
import {useCart} from "@/lib/cart";
import {useUI} from "@/lib/ui";
import {trackCommerce} from "@/lib/analytics-client";
import type {Product} from "@/lib/types";
import type {PublicStore} from "@/lib/public-store";

export function ProductPageShell({children,products,info,navigation,announcement,viewedSlug}:{children:React.ReactNode;viewedSlug?:string;products:Product[];info:PublicStore;navigation:{href:string;label:string}[];announcement?:string}){
 const [checkout,setCheckout]=React.useState(false);
 const hydrate=useProductStore(s=>s.hydrate),authOpen=useUI(s=>s.authOpen),accountOpen=useUI(s=>s.accountOpen),setAuthOpen=useUI(s=>s.setAuthOpen),setAccountOpen=useUI(s=>s.setAccountOpen);
 React.useEffect(()=>{hydrate(products);},[hydrate,products]);
 React.useEffect(()=>{if(viewedSlug)useUI.getState().recordViewed(viewedSlug);},[viewedSlug]);
 const preview=process.env.NEXT_PUBLIC_BACKEND!=="1";
 return <ProductActionsProvider products={products}><div className="flex min-h-screen flex-col"><Header homeHref="/" skipTarget="#top" announcement={announcement} navigation={navigation} deliveryNote={info.deliveryNote}/>{children}<Footer info={info} navigation={navigation}/><WhatsAppFab number={info.whatsapp}/><CartDrawer onCheckout={()=>{trackCommerce("begin_checkout",useCart.getState().items.map(i=>({item_id:i.productId+":"+i.packId,price:i.unitPrice,quantity:i.qty})));setCheckout(true);}}/><ProductDialog whatsapp={info.whatsapp}/>{preview?<Dialog open={checkout||authOpen||accountOpen} onOpenChange={o=>{if(!o){setCheckout(false);setAuthOpen(false);setAccountOpen(false);}}}><DialogContent><DialogTitle>Storefront preview</DialogTitle><DialogDescription>Explore the catalogue and basket. Customer accounts, order placement and payments are available on the commercial server.</DialogDescription></DialogContent></Dialog>:<><CheckoutDialog open={checkout} onOpenChange={setCheckout} supportPhone={info.phone}/><AuthDialog/><AccountDrawer/></>}</div></ProductActionsProvider>;
}
