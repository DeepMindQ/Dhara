import {getSettings} from "@/lib/server/settings";
import {publicStore} from "@/lib/public-store";
export const dynamic="force-dynamic";
export async function GET(){try{return Response.json(publicStore(await getSettings()),{headers:{"cache-control":"no-store"}});}catch{return Response.json({error:"Contact details unavailable"},{status:503});}}
