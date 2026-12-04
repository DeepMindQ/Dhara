import {getSettings} from "@/lib/server/settings";
import {env} from "@/lib/env";
export const dynamic="force-dynamic";
export async function GET(){
 try{const settings=await getSettings();return Response.json({shippingFee:settings.shippingFee,freeShippingThreshold:settings.freeShippingThreshold,codEnabled:settings.codEnabled,onlineMode:env.razorpayEnabled?"razorpay":env.paymentSimulation?"simulation":"off"},{headers:{"cache-control":"no-store"}});}
 catch{return Response.json({error:"Checkout configuration unavailable"},{status:503,headers:{"cache-control":"no-store"}});}
}
