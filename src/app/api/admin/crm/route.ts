import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole,can} from "@/lib/server/roles";
import {crmPortfolio,SEGMENTS} from "@/lib/crm-intelligence";
import {crmUserSelect,crmOrderSelect,crmCaseSelect,taskAction,taskCommand} from "@/lib/server/crm";
import {reportWorkbook} from "@/lib/server/xlsx";
import {audit} from "@/lib/server/audit";
export async function GET(req:Request){return guarded(async()=>{
 const actor=await requireRole("customers","view"),q=new URL(req.url).searchParams,segment=q.get("segment")??"",search=(q.get("q")??"").trim().toLowerCase(),mode=q.get("mode")??"all",format=q.get("format")??"json",id=q.get("id")??"",now=new Date(),page=Number(q.get("page")??1);
 if(search.length>100||id.length>120||!["all","retention","service","consent"].includes(mode)||!["json","xlsx"].includes(format)||segment&&!(SEGMENTS as readonly string[]).includes(segment)||!Number.isSafeInteger(page)||page<1||page>10000)return json({error:"Invalid CRM filter"},400);
 if(format==="xlsx"&&!can(actor.role,"reports","manage",actor.staffAccess))return json({error:"Report export permission required"},403);
 const result=await db.$transaction(async tx=>{
 const users=await tx.user.findMany({where:{role:"CUSTOMER",...(id?{id}:{})},select:crmUserSelect,orderBy:{id:"asc"},take:10001});
 if(id&&!users.length)throw json({error:"Customer not found"},404);if(users.length>10000)throw json({error:"CRM account limit exceeded"},422);
 const ids=users.map(c=>c.id),[orders,cases,tasks,staff,returns]=await Promise.all([
 tx.order.findMany({where:{userId:{in:ids}},select:crmOrderSelect,orderBy:{createdAt:"desc"},take:50001}),
 tx.supportTicket.findMany({where:{userId:{in:ids}},select:crmCaseSelect,orderBy:{createdAt:"desc"},take:20001}),
 tx.customerFollowUp.findMany({where:{customerId:{in:ids}},orderBy:{dueAt:"asc"},take:10001}),
 tx.user.findMany({where:{isActive:true,role:{in:["SUPER_ADMIN","OPERATIONS","SUPPORT"]}},select:{id:true,name:true},orderBy:{name:"asc"},take:501}),
 id?tx.returnRequest.findMany({where:{order:{userId:id}},select:{returnNo:true,type:true,status:true,createdAt:true,order:{select:{orderNo:true}}},orderBy:{createdAt:"desc"},take:101}):Promise.resolve([])
 ]);
 if(orders.length>50000||cases.length>20000||tasks.length>10000||staff.length>500)throw json({error:"CRM evidence volume exceeded"},422);
 const portfolio=crmPortfolio(users,orders,cases,now),map=new Map(users.map(c=>[c.id,c])),openTasks=tasks.filter(t=>t.status==="open"),taskCounts=new Map<string,number>();for(const t of openTasks)taskCounts.set(t.customerId,(taskCounts.get(t.customerId)??0)+1);const rows=portfolio.rows.map(m=>{const c=map.get(m.id)!;return {...m,name:c.name,email:c.email,isActive:c.isActive,isVerified:c.isVerified,deleteRequested:!!c.deleteRequestAt,openTasks:taskCounts.get(c.id)??0};});
 const filtered=rows.filter(r=>(!segment||r.segment===segment)&&(!search||(r.name+" "+r.email).toLowerCase().includes(search))&&(mode==="all"||mode==="retention"&&r.retentionOpportunity||mode==="service"&&r.openCases>0||mode==="consent"&&r.marketingEligible)).sort((a,b)=>b.netCollectedPaise-a.netCollectedPaise||a.id.localeCompare(b.id));
 const metricsById=new Map(rows.map(r=>[r.id,r]));const taskRows=tasks.map(t=>({...t,customerName:map.get(t.customerId)?.name??"Unavailable",assigneeName:staff.find(s=>s.id===t.assigneeId)?.name??"Inactive or unavailable",eligible:t.kind==="service"?!map.get(t.customerId)?.deleteRequestAt:Boolean(metricsById.get(t.customerId)?.marketingEligible&&!metricsById.get(t.customerId)?.openCases)}));
 const detail=id?{customer:users[0],metrics:portfolio.rows[0],orders:orders.slice(0,100).map(o=>({...o,items:o.items.slice(0,50)})),orderCount:orders.length,cases:cases.slice(0,100),caseCount:cases.length,returns:returns.slice(0,100),returnsTruncated:returns.length>100,tasks:taskRows.slice(0,100),taskCount:taskRows.length}:null;
 return {summary:{...portfolio.summary,openTasks:openTasks.length,overdueTasks:openTasks.filter(t=>t.dueAt<now).length},segments:portfolio.segments,filtered,detail,staff,taskRows:taskRows.filter(t=>t.status==="open").slice(0,200),taskCount:openTasks.length,asOf:now.toISOString(),canManage:can(actor.role,"support","manage",actor.staffAccess),canExport:can(actor.role,"reports","manage",actor.staffAccess),actorId:actor.id,actorRole:actor.role};
 },{isolationLevel:"RepeatableRead",timeout:30000,maxWait:10000});
 if(format==="xlsx"){const cols=["segment","confirmed","delivered","recencyDays","orderValuePaise","netCollectedPaise","refundPaise","couponOrders","openCases","marketingEligible","retentionOpportunity"];const wb=reportWorkbook(cols,result.filtered.map(r=>({segment:r.segment,confirmed:r.confirmed,delivered:r.delivered,recencyDays:r.recencyDays,orderValuePaise:r.orderValuePaise,netCollectedPaise:r.netCollectedPaise,refundPaise:r.refundPaise,couponOrders:r.couponOrders,openCases:r.openCases,marketingEligible:String(r.marketingEligible),retentionOpportunity:String(r.retentionOpportunity)})),[["As of",result.asOf],["Scope","Filtered linked customer accounts; no names, email, phone or IDs exported"],["Value","Historical recorded net collections, not predicted CLV or profit. Money in paise."],["Segmentation","No purchase / 90+ days lapsed / 60+ days at risk / 3+ deliveries loyal / repeat / new"],["Retention","Recorded consent and no open service case; no automated contact"]]);await audit(actor,"crm.export","report","crm-intelligence",{after:{segment,mode,rows:result.filtered.length}});return new Response(new Uint8Array(wb),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="customer-intelligence.xlsx"',"Cache-Control":"no-store"}});}
 const {filtered,...rest}=result;return json({...rest,customers:filtered.slice((page-1)*25,page*25).map(({products,...r})=>{void products;return r;}),total:filtered.length,page,pageSize:25});
 });}
export async function POST(req:Request){return guarded(async()=>{const actor=await requireRole("support","manage"),p=taskCommand.safeParse(await req.json().catch(()=>null));if(!p.success)return json({error:p.error.issues[0]?.message??"Invalid follow-up command"},400);return json(await taskAction(actor,p.data),p.data.action==="create"?201:200);});}
