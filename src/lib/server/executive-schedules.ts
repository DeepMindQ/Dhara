import {db} from "@/lib/db";
import {closedReportPeriod,type Cadence} from "@/lib/executive-report";
import {executiveReport} from "./executive-report";
import {DAY} from "@/lib/sales-intelligence";
export async function processExecutiveSchedules(now=new Date()){
 const removed=await db.executiveReportRun.deleteMany({where:{createdAt:{lt:new Date(+now-90*DAY)}}});
 const schedules=await db.executiveReportSchedule.findMany({where:{active:true},orderBy:{createdAt:"asc"},take:21});
 let generated=0,failed=0,skipped=0;
 for(const s of schedules.slice(0,20)){
 const period=closedReportPeriod(now,s.cadence as Cadence);if(!period)continue;
 if(await db.executiveReportRun.findUnique({where:{scheduleId_fromDay_toDay:{scheduleId:s.id,fromDay:period.from,toDay:period.to}},select:{id:true}})){skipped++;continue;}
 if(generated+failed>=3)break;
 try{const result=await db.$transaction(async tx=>{
 const lock=await tx.$queryRaw<{locked:boolean}[]>`SELECT pg_try_advisory_xact_lock(hashtext(${"executive-schedule:"+s.id})) AS locked`;if(!lock[0]?.locked)return false;
 const current=await tx.executiveReportSchedule.findUnique({where:{id:s.id}});if(!current?.active||current.revision!==s.revision)return false;
 const owner=await tx.user.findUnique({where:{id:current.ownerId},select:{isActive:true,role:true}});if(!owner?.isActive||owner.role!=="SUPER_ADMIN")return false;
 if(await tx.executiveReportRun.findUnique({where:{scheduleId_fromDay_toDay:{scheduleId:s.id,fromDay:period.from,toDay:period.to}},select:{id:true}}))return false;
 const report=await executiveReport(tx,period.from,period.to,now);
 await tx.executiveReportRun.create({data:{scheduleId:s.id,fromDay:period.from,toDay:period.to,snapshot:JSON.stringify(report)}});
 return true;
 },{isolationLevel:"RepeatableRead",timeout:60000,maxWait:10000});if(result)generated++;else skipped++;
 }catch{failed++;}
 }
 return {generated,failed,skipped,purged:removed.count};
}
