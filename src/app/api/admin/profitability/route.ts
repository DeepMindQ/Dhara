import {db} from "@/lib/db";
import {json,guarded} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {audit} from "@/lib/server/audit";
import {parseRupees} from "@/lib/server/payment-money";
import {cashLock} from "@/lib/server/cash-journal";
import {managementContribution} from "@/lib/server/management-contribution";
import {z} from "zod";
export async function GET(req:Request){
 return guarded(async()=>{
  await requireRole("payments","manage");
  const q=new URL(req.url).searchParams,month=q.get("month")??new Date(Date.now()+19800000).toISOString().slice(0,7);
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return json({error:"Invalid reporting month"},400);
  const start=new Date(month+"-01T00:00:00+05:30"),[y,m]=month.split("-").map(Number),end=new Date(Date.UTC(y,m,1)-19800000);
  const report=await db.$transaction(tx=>managementContribution(tx,start,end),{isolationLevel:"RepeatableRead",timeout:25000,maxWait:10000});return json({month,...report,expenses:report.expenses.slice(0,500)});
 });
}
const entry=z.object({action:z.literal("record"),orderNo:z.string().trim().max(80).optional(),category:z.enum(["courier","packaging","order_other","rent","utilities","marketing","staff","other_overhead"]),amount:z.string(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),reference:z.string().trim().min(3).max(100),note:z.string().trim().max(300).optional()});
const reverse=z.object({action:z.literal("reverse"),id:z.string(),reason:z.string().trim().min(8).max(300)});
export async function POST(req:Request){
 return guarded(async()=>{
  const actor=await requireRole("payments","manage"),p=z.discriminatedUnion("action",[entry,reverse]).safeParse(await req.json().catch(()=>null));
  if(!p.success)return json({error:"Complete expense evidence"},400);
  const input=p.data;
  if(input.action==="reverse"){return db.$transaction(async tx=>{await cashLock(tx);if(await tx.cashJournalEntry.count({where:{kind:"expense",sourceId:input.id,reversedAt:null}}))throw json({error:"Reverse linked cash evidence first"},409);const changed=await tx.businessExpense.updateMany({where:{id:input.id,reversedAt:null},data:{reversedAt:new Date(),reversalReason:input.reason}});if(changed.count!==1)return json({error:"Expense already reversed or missing"},409);await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"expense.reverse",entity:"businessExpense",entityId:input.id,after:JSON.stringify({reason:input.reason})}});return json({ok:true});});}
  let amountPaise:number;try{amountPaise=parseRupees(input.amount);}catch{return json({error:"Invalid amount; use up to two decimals"},400);}
  const date=new Date(input.date+"T00:00:00+05:30");if(!Number.isFinite(+date)||new Date(+date+19800000).toISOString().slice(0,10)!==input.date||+date>Date.now())return json({error:"Invalid incurred date"},400);
  const orderCategory=["courier","packaging","order_other"].includes(input.category);
  if(orderCategory!==Boolean(input.orderNo))return json({error:"Order-linked costs require order number; overhead must be unlinked"},400);
  if(amountPaise===0&&(!input.note||input.note.length<8))return json({error:"Zero cost requires explicit evidence"},400);
  const order=input.orderNo?await db.order.findUnique({where:{orderNo:input.orderNo}}):null;if(input.orderNo&&!order)return json({error:"Order not found"},404);
  if(await db.businessExpense.findUnique({where:{category_reference:{category:input.category,reference:input.reference}}}))return json({error:"Expense reference already registered"},409);
  const expense=await db.businessExpense.create({data:{orderId:order?.id,category:input.category,amountPaise,incurredAt:date,reference:input.reference,note:input.note,createdBy:actor.id}});
  await audit(actor,"expense.record","businessExpense",expense.id,{after:{category:expense.category,amountPaise,reference:expense.reference}});return json({expense},201);
 });
}
