import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {customerMetrics} from "@/lib/server/customer-metrics";
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 return guarded(async()=>{
 await requireRole("customers","view");
 const {id}=await params;
 const customer=await db.user.findFirst({where:{id,role:"CUSTOMER"},select:{id:true,name:true,email:true,phone:true,isActive:true,isVerified:true,marketingOptIn:true,createdAt:true,deleteRequestAt:true,lastLoginAt:true}});
 if(!customer)return json({error:"Customer not found"},404);
 const [orders,tickets,returns]=await Promise.all([
 db.order.findMany({where:{userId:id},orderBy:{createdAt:"desc"},select:{id:true,orderNo:true,total:true,status:true,createdAt:true,source:true,payments:{select:{amount:true,status:true}},refunds:{select:{amount:true,status:true}}}}),
 db.supportTicket.findMany({where:{userId:id},orderBy:{createdAt:"desc"},take:30,select:{ticketNo:true,subject:true,status:true,priority:true,createdAt:true}}),
 db.returnRequest.findMany({where:{userId:id},orderBy:{createdAt:"desc"},take:30,select:{returnNo:true,type:true,status:true,createdAt:true,order:{select:{orderNo:true}}}})
 ]);
 return json({customer,metrics:customerMetrics(orders),orders:orders.slice(0,100).map(({payments,refunds,...o})=>{void payments;void refunds;return o;}),tickets,returns});
 });
}
