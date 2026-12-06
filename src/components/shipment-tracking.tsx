"use client";
import {Button} from "@/components/ui/button";
import {Copy,ExternalLink,Truck} from "lucide-react";
import {toast} from "sonner";
import {isXpressbees,XPRESSBEES_TRACKING} from "@/lib/tracking";
export function ShipmentTracking({courier,awb}:{courier:string|null|undefined;awb:string|null|undefined}){
 if(!awb)return null;
 return <div className="rounded-xl border bg-card p-3"><div className="flex items-center gap-2"><Truck className="h-5 w-5 text-leaf-dark"/><div className="min-w-0 flex-1"><p className="text-xs text-muted-foreground">{courier||"Courier"} · Tracking reference</p><p className="break-all font-mono text-sm font-semibold text-forest">{awb}</p></div><Button aria-label="Copy tracking number" size="sm" variant="outline" onClick={async()=>{try{await navigator.clipboard.writeText(awb);toast.success("Tracking number copied");}catch{toast.error("Copy the tracking number manually");}}}><Copy className="mr-1 h-3.5 w-3.5"/>Copy</Button></div>{isXpressbees(courier)&&<Button asChild className="mt-3 w-full bg-leaf-dark text-cream"><a href={XPRESSBEES_TRACKING} target="_blank" rel="noopener noreferrer">Track on Xpressbees <ExternalLink className="ml-2 h-4 w-4"/></a></Button>}<p className="mt-2 text-xs text-muted-foreground">Dhara records order status manually. Check the courier website for live shipment movement. If no tracking link is shown, use the reference on the named courier’s official website or contact Dhara support.</p></div>;
}
