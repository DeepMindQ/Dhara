import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
// Physical-store sales must never consume separately allocated online stock.
export async function POST(){return guarded(async()=>{await requireRole("orders","manage");return json({error:"Offline order creation is outside the online store scope"},403);});}
