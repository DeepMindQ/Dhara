"use client";
import {Minus,Plus} from "lucide-react";
export function QuantityControl({value,max,onChange}:{value:number;max:number;onChange:(n:number)=>void}){
 const qty=max>0?Math.max(1,Math.min(value,max)):0;
 return <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium">Quantity</span><div role="group" aria-label="Quantity" className="inline-flex items-center overflow-hidden rounded-lg border bg-background"><button type="button" aria-label="Decrease quantity" disabled={qty<=1} onClick={()=>onChange(qty-1)} className="flex h-11 w-11 items-center justify-center disabled:opacity-40"><Minus className="h-4 w-4" aria-hidden="true"/></button><output aria-live="polite" className="w-9 text-center font-semibold tabular-nums">{qty}</output><button type="button" aria-label="Increase quantity" disabled={qty>=max} onClick={()=>onChange(qty+1)} className="flex h-11 w-11 items-center justify-center disabled:opacity-40"><Plus className="h-4 w-4" aria-hidden="true"/></button></div></div>;
}
