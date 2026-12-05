import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
export async function GET(){return guarded(async()=>{await requireRole("inventory","view");return json({error:"Supply chain reporting is outside the online store scope"},403);});}
