"use client";
import {trackCommerce} from "@/lib/analytics-client";
import {useRouter} from "next/navigation";
import {useCart} from "@/lib/cart";
import {Button} from "@/components/ui/button";
import {toast} from "sonner";
import type {Product,Pack} from "@/lib/types";
export function ProductPackBuy({product,pack}:{product:Product;pack:Pack}){
 const router=useRouter();const add=useCart(s=>s.add);const open=useCart(s=>s.setCartOpen);
 return <Button disabled={(pack.stock??0)<=0} onClick={()=>{if(!add(product,pack)){toast.info("Basket quantity limit reached");return;}trackCommerce("add_to_cart",[{item_id:product.id+":"+pack.id,price:pack.price,quantity:1}]);open(true);router.push("/");}} aria-label={`Add ${product.name} ${pack.label} to basket`}>Add to basket</Button>;
}
