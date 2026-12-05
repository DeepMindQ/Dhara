import {db} from "@/lib/db";
export const dynamic="force-dynamic";
export async function GET(){
 const release=process.env.NEXT_PUBLIC_DHARA_RELEASE_ID??"unavailable";
 try{await db.$queryRaw`SELECT 1`;return Response.json({status:"ok",release},{headers:{"cache-control":"no-store"}});}catch{return Response.json({status:"unavailable",release},{status:503,headers:{"cache-control":"no-store"}});}
}
