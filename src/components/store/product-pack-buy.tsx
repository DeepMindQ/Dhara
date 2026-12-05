"use client";
import {useState} from "react";
import {trackCommerce} from "@/lib/analytics-client";
import {useCart} from "@/lib/cart";
import {Button} from "@/components/ui/button";
import {toast} from "sonner";
import {formatINR} from "@/lib/format";
import {remainingPackQuantity} from "@/lib/purchase-quantity";
import {packVolumeSavings} from "@/lib/catalogue-discovery";
import {QuantityControl} from "./quantity-control";
import type {Product,Pack} from "@/lib/types";
export function ProductPackBuy({product,pack}:{product:Product;pack:Pack}){
 const [quantity,setQuantity]=useState(1),items=useCart(s=>s.items);
 const saving=packVolumeSavings(pack,product.packs,true);
 const max=remainingPackQuantity(product.id,pack,items,true),qty=max>0?Math.min(quantity,max):0;
 function add(){const state=useCart.getState(),remaining=remainingPackQuantity(product.id,pack,state.items,true);if(qty<1||qty>remaining||!state.add(product,pack,qty)){toast.info("Basket quantity limit reached");return;}trackCommerce("add_to_cart",[{item_id:product.id+":"+pack.id,price:pack.price,quantity:qty}]);toast.success(qty+" × "+pack.label+" added to basket");state.setCartOpen(true);}
 return <div className="mt-4 space-y-3"><p role="status" className="text-sm font-medium text-leaf-dark">{(pack.stock??0)<=0?"Out of stock":max===0?"Available stock or basket limit reached":"In stock · "+max+" more can be added"}</p>{saving&&<p className="text-sm font-semibold text-leaf-dark">Save {formatINR(saving.savings)} compared with {saving.count} × {saving.label}.</p>}<QuantityControl value={quantity} max={max} onChange={setQuantity}/><Button className="h-12 w-full rounded-full text-sm font-semibold" disabled={max<=0} onClick={add} aria-label={`Add ${product.name} ${pack.label} to basket`}>{max>0?"Add to basket · "+formatINR(Math.round(pack.price*100)*qty/100):(pack.stock??0)<=0?"Out of stock":"Basket limit reached"}</Button></div>;
}
