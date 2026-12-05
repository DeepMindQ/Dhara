"use client";
import * as React from "react";
export type CheckoutConfig={shippingFee:number;freeShippingThreshold:number;codEnabled:boolean;onlineMode:"off"|"razorpay"|"simulation"};
const preview=process.env.NEXT_PUBLIC_BACKEND!=="1";
const staticConfig:CheckoutConfig={shippingFee:59,freeShippingThreshold:999,codEnabled:true,onlineMode:"off"};
export function useCheckoutConfig(open:boolean){
 const [config,setConfig]=React.useState<CheckoutConfig|null>(preview?staticConfig:null);
 const [error,setError]=React.useState(false);
 React.useEffect(()=>{if(!open||preview)return;let alive=true;setConfig(null);setError(false);void fetch("/api/store/checkout-config",{cache:"no-store"}).then(async r=>{if(!r.ok)throw Error();const data=await r.json() as CheckoutConfig;if(alive){setConfig(data);setError(false);}}).catch(()=>{if(alive){setConfig(null);setError(true);}});return()=>{alive=false};},[open]);
 return {config,error};
}
export function configuredShipping(subtotal:number,config:CheckoutConfig){return subtotal===0||subtotal>=config.freeShippingThreshold?0:config.shippingFee;}
