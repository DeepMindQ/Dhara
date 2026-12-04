"use client";
import {useRouter} from "next/navigation";
import {useCart} from "@/lib/cart";
import {Button} from "@/components/ui/button";
import type {Product,Pack} from "@/lib/types";
export function ProductPackBuy({product,pack}:{product:Product;pack:Pack}){
 const router=useRouter();const add=useCart(s=>s.add);const open=useCart(s=>s.setCartOpen);
 return <Button disabled={(pack.stock??0)<=0} onClick={()=>{add(product,pack);open(true);router.push("/");}} aria-label={`Add ${product.name} ${pack.label} to basket`}>Add to basket</Button>;
}
