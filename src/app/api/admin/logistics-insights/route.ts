import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {logisticsInsights,operationalStatuses} from "@/lib/logistics-insights";
import {salesRange,istDate,DAY} from "@/lib/sales-intelligence";
import {reportWorkbook} from "@/lib/server/xlsx";
import {audit} from "@/lib/server/audit";
export async function GET(req:Request){return guarded(async()=>{
 const actor=await requireRole("orders","view"),q=new URL(req.url).searchParams,now=new Date(),to=q.get("to")??istDate(now),from=q.get("from")??istDate(new Date(+now-29*DAY)),source=q.get("source")??"",format=q.get("format")??"json";
 if(!["","website","phone","whatsapp","walk_in"].includes(source)||!["json","xlsx"].includes(format))return json({error:"Invalid logistics filter"},400);
 let range:ReturnType<typeof salesRange>;try{range=salesRange(from,to);if(range.days>93)throw Error("Choose at most 93 days");}catch(e){return json({error:(e as Error).message},400);}
 const dates={gte:range.start,lt:range.end},scope=source?{source}:{};
 const select={orderNo:true,source:true,city:true,status:true,courier:true,trackingNumber:true,createdAt:true,expectedDelivery:true,dispatchedAt:true,deliveredAt:true} as const;
 const data=await db.$transaction(async tx=>{const [cohort,open]=await Promise.all([tx.order.findMany({where:{...scope,OR:[{createdAt:dates},{dispatchedAt:dates},{deliveredAt:dates}]},select,take:20001}),tx.order.findMany({where:{...scope,status:{in:operationalStatuses}},select,take:20001})]);if(cohort.length>20000||open.length>20000)throw json({error:"Too many logistics records; select a narrower period or channel"},422);return logisticsInsights(cohort,open,range,now);},{isolationLevel:"RepeatableRead",timeout:20000,maxWait:10000});
 if(format==="xlsx"){const rows=data.records.map(o=>({order:o.orderNo,channel:o.source,city:o.city,status:o.status,courier:o.courier,tracking:o.trackingNumber,age_hours:o.ageHours,expected:o.expectedDelivery?.toISOString()??"",exceptions:o.flags.join(", ")}));const metadata:(string|number|null)[][]=[["From IST",from],["To IST",to],["Channel",source||"All"],["As of",data.asOf],["Scope","Current open workbench; period metrics use individual event timestamps"],["SLA","On-time denominator only delivered orders with recorded expected delivery"],["Tracking","Manually recorded courier evidence, not carrier telemetry"]];for(const [k,v] of Object.entries(data.summary))metadata.push([k,v]);const file=reportWorkbook(["order","channel","city","status","courier","tracking","age_hours","expected","exceptions"],rows,metadata);await audit(actor,"logistics.export","report","logistics-insights");return new Response(new Uint8Array(file),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="logistics-workbench.xlsx"',"Cache-Control":"no-store"}});}
 return json({...data,records:data.records.slice(0,200),recordCount:data.records.length});
 });}
