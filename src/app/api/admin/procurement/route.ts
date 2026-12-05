import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
// Retain historical data and server implementation, but no commercial procurement endpoint.
export async function GET(){return guarded(async()=>{await requireRole("inventory","view");return json({error:"Procurement is outside the online store scope"},403);});}
export async function POST(){return guarded(async()=>{await requireRole("inventory","manage");return json({error:"Procurement is outside the online store scope"},403);});}
