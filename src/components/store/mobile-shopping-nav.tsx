"use client";
import * as React from "react";
import {Home,ShoppingBag,Search,ShoppingBasket,UserRound} from "lucide-react";
import {useRouter} from "next/navigation";
import {useAuth,BACKEND_ON} from "@/lib/auth";
import {useUI} from "@/lib/ui";
import {useCart,cartCount} from "@/lib/cart";
export function MobileShoppingNav(){
 const router=useRouter(),user=useAuth(s=>s.user),setAuth=useUI(s=>s.setAuthOpen),setAccount=useUI(s=>s.setAccountOpen),setBasket=useCart(s=>s.setCartOpen),count=useCart(s=>cartCount(s.items));
 const [active,setActive]=React.useState("home");
 React.useEffect(()=>{const update=()=>{const shop=document.getElementById("shop");setActive(shop&&shop.getBoundingClientRect().top<=window.innerHeight/2?"shop":"home");};window.addEventListener("scroll",update,{passive:true});update();return()=>window.removeEventListener("scroll",update);},[]);
 const cls=(selected=false)=>"relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1 text-[11px] font-semibold leading-tight "+(selected?"bg-accent text-leaf-dark":"text-foreground");
 return <nav data-mobile-shopping-nav="true" aria-label="Mobile shopping" className="fixed inset-x-0 bottom-0 z-40 border-t border-gold/30 bg-card px-2 pt-1 pb-[max(.25rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-16px_rgba(59,44,24,.5)] md:hidden"><div className="mx-auto grid max-w-md grid-cols-5 gap-1">
 <a href="#top" aria-label="Mobile home" aria-current={active==="home"?"location":undefined} className={cls(active==="home")}><Home className="h-5 w-5" aria-hidden="true"/>Home</a>
 <a href="#shop" aria-label="Mobile shop" aria-current={active==="shop"?"location":undefined} className={cls(active==="shop")}><ShoppingBag className="h-5 w-5" aria-hidden="true"/>Shop</a>
 <button type="button" aria-label="Mobile search" className={cls()} onClick={()=>{document.querySelector<HTMLInputElement>('header input[aria-label="Search products"]')?.focus();}}><Search className="h-5 w-5" aria-hidden="true"/>Search</button>
 <button type="button" aria-label={"Mobile basket, "+count+" items"} className={cls()} onClick={()=>setBasket(true)}><span className="relative"><ShoppingBasket className="h-5 w-5" aria-hidden="true"/>{count>0&&<span aria-hidden="true" className="absolute -right-2 -top-2 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 text-primary-foreground">{count}</span>}</span>Basket</button>
 <button type="button" aria-label="Mobile account" className={cls()} onClick={()=>user?(BACKEND_ON?router.push("/account"):setAccount(true)):setAuth(true)}><UserRound className="h-5 w-5" aria-hidden="true"/>Account</button>
 </div></nav>;
}
