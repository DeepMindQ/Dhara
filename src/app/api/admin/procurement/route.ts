import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole,can} from "@/lib/server/roles";
import {purchaseAction,purchaseInclude} from "@/lib/server/procurement";
import {purchaseCommand} from "@/lib/procurement";
import {packsOf} from "@/lib/server/orders";
export async function GET(){return guarded(async()=>{const actor=await requireRole("inventory","view");if(!["SUPER_ADMIN","OPERATIONS","FINANCE"].includes(actor.role))return json({error:"Procurement access required"},403);
 const [orders,suppliers,products]=await Promise.all([db.purchaseOrder.findMany({include:purchaseInclude,orderBy:{createdAt:"desc"},take:501}),db.supplier.findMany({where:{active:true},select:{id:true,name:true},orderBy:{name:"asc"},take:501}),db.product.findMany({where:{isActive:true},orderBy:{name:"asc"},take:2001})]);
 if(orders.length>500||suppliers.length>500||products.length>2000)return json({error:"Procurement register exceeds supported size"},422);
 return json({orders,suppliers,products:products.map(p=>({id:p.id,name:p.name,packs:packsOf(p).map(pk=>({id:pk.id,label:pk.label}))})),canManage:can(actor.role,"inventory","manage",actor.staffAccess),canApprove:actor.role==="SUPER_ADMIN"});
 });}
export async function POST(req:Request){return guarded(async()=>{const actor=await requireRole("inventory","manage"),parsed=purchaseCommand.safeParse(await req.json().catch(()=>null));if(!parsed.success)return json({error:parsed.error.issues[0]?.message??"Invalid procurement command"},400);return json(await purchaseAction(actor,parsed.data),parsed.data.action==="create"?201:200);});}
