import {getSettings} from "@/lib/server/settings";
import {isServiceablePin} from "@/lib/server/serviceability";
import {env} from "@/lib/env";
export const dynamic="force-dynamic";
export async function GET(req:Request){const pin=new URL(req.url).searchParams.get("pin")??"";if(!/^[1-9]\d{5}$/.test(pin))return Response.json({error:"Enter a valid six-digit PIN code"},{status:400});try{const s=await getSettings();return Response.json({serviceable:isServiceablePin(pin,s.deliveryPinPrefixes,env.isProduction)},{headers:{"cache-control":"no-store"}});}catch{return Response.json({error:"Delivery check unavailable"},{status:503});}}
