// User & role management (Section 2/5): create staff accounts and assign
// module-level permissions via the four roles. Super Admin only.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole, ADMIN_ROLES, MODULES, can } from "@/lib/server/roles";
import { Prisma } from "@prisma/client";
import { hashPassword } from "@/lib/server/auth";
import { z } from "zod";

export async function GET() {
  return guarded(async () => {
    await requireRole("users", "manage");
    const staff = await db.user.findMany({
      where: { role: { in: ADMIN_ROLES as unknown as string[] } },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        staffRevision:true,
        totpEnabled:true,
        lockedUntil:true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
    const activity=await db.auditLog.groupBy({by:["actorId"],where:{actorId:{in:staff.map(s=>s.id)},createdAt:{gte:new Date(Date.now()-30*86400000)}},_count:{_all:true},_max:{createdAt:true}});
    const byActor=new Map(activity.map(a=>[a.actorId,a]));
    return json({staff:staff.map(s=>({...s,actions30:byActor.get(s.id)?._count._all??0,lastActionAt:byActor.get(s.id)?._max.createdAt??null})),permissions:MODULES.map(module=>({module,roles:Object.fromEntries(ADMIN_ROLES.map(role=>[role,can(role,module,"manage")?"Manage":can(role,module)?"View":"None"]))}))});
  });
}

const recoveryPassword=z.string().min(12).max(72).refine(p=>/[A-Z]/.test(p)&&/[a-z]/.test(p)&&/[0-9]/.test(p)&&/[^A-Za-z0-9]/.test(p),"Use uppercase, lowercase, number and symbol");
const createSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: recoveryPassword,
  role: z.enum(["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"]),
});

export async function POST(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("users", "manage");
    const parsed = createSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success)
      return json({ error: "Name, email, strong 12+ character password and role are required" }, 400);
    const input = parsed.data;
    const email = input.email.toLowerCase();
    const user=await db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"staff-access-management"}))`;
      const currentActor=await tx.user.findUnique({where:{id:actor.id},select:{role:true,isActive:true}});
      if(!currentActor?.isActive||currentActor.role!=="SUPER_ADMIN")throw json({error:"Owner access no longer valid"},403);
      if(await tx.user.findUnique({where:{email}}))throw json({error:"Email already in use"},409);
      const created=await tx.user.create({data:{name:input.name,email,passwordHash:hashPassword(input.password),role:input.role,isVerified:true},select:{id:true,name:true,email:true,role:true,isActive:true,lastLoginAt:true,createdAt:true,staffRevision:true,totpEnabled:true}});
      await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"staff.create",entity:"user",entityId:created.id,after:JSON.stringify({email,role:input.role})}});
      return created;
    }).catch(e=>{if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2002")throw json({error:"Email already in use"},409);throw e;});
    return json({ staff: user }, 201);
  });
}

const patchSchema = z.object({
  id: z.string().min(1),
  revision:z.number().int().positive().optional(),
  role: z.enum(["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"]).optional(),
  isActive: z.boolean().optional(),
  name:z.string().trim().min(2).max(80).optional(),
  resetPassword:recoveryPassword.optional(),
  resetMfa:z.literal(true).optional(),
  revokeSessions:z.literal(true).optional(),
  unlock:z.literal(true).optional(),
  reason:z.string().trim().min(8).max(300).optional(),
});

export async function PATCH(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("users", "manage");
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid update" }, 400);
    const input = parsed.data;
    if((input.resetPassword||input.resetMfa||input.revokeSessions||input.unlock||input.role||input.isActive!==undefined)&&!input.reason)return json({error:"Provide a reason for this access or security action"},400);
    const recoveryActions=[Boolean(input.resetPassword),Boolean(input.resetMfa),Boolean(input.revokeSessions),Boolean(input.unlock)].filter(Boolean).length;
    if(recoveryActions>1||recoveryActions===1&&(input.role!==undefined||input.isActive!==undefined||input.name!==undefined))return json({error:"Security recovery commands must be performed and audited separately"},400);
    if(!input.name&&!input.role&&input.isActive===undefined&&!input.resetPassword&&!input.resetMfa&&!input.revokeSessions&&!input.unlock)return json({error:"No changes supplied"},400);
    await db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"staff-access-management"}))`;
      const currentActor=await tx.user.findUnique({where:{id:actor.id},select:{role:true,isActive:true}});
      if(!currentActor?.isActive||currentActor.role!=="SUPER_ADMIN")throw json({error:"Owner access no longer valid"},403);
      const user=await tx.user.findUnique({where:{id:input.id}});
      if(!user||!(ADMIN_ROLES as readonly string[]).includes(user.role))throw json({error:"Staff member not found"},404);
      if(input.revision!==undefined&&input.revision!==user.staffRevision)throw json({error:"Employee record changed; refresh before retrying"},409);
      if(user.id===actor.id&&(input.role||input.isActive===false||input.resetPassword||input.resetMfa||input.revokeSessions||input.unlock))throw json({error:"Use your own account security settings for personal recovery"},400);
      if(user.role==="SUPER_ADMIN"&&user.isActive&&(input.isActive===false||input.role&&input.role!=="SUPER_ADMIN")&&await tx.user.count({where:{role:"SUPER_ADMIN",isActive:true}})<=1)throw json({error:"At least one active owner must remain"},409);
      const security=Boolean(input.role||input.isActive!==undefined||input.resetPassword||input.resetMfa||input.revokeSessions||input.unlock);
      const updated=await tx.user.update({where:{id:user.id},data:{
        ...(input.name?{name:input.name}:{}),...(input.role?{role:input.role,staffAccess:input.role==="SUPER_ADMIN"?"{}":user.staffAccess}:{}),...(input.isActive!==undefined?{isActive:input.isActive}:{}),
        ...(input.resetPassword?{passwordHash:hashPassword(input.resetPassword)}:{}),
        ...(input.resetMfa?{totpEnabled:false,totpSecret:null,totpLastStep:-1}:{}),
        ...(input.unlock||input.resetPassword?{loginAttempts:0,lockedUntil:null}:{}),
        staffRevision:{increment:1},
        ...(security?{sessionEpoch:{increment:1}}:{})
      }});
      const action=input.resetPassword?"staff.password_reset":input.resetMfa?"staff.mfa_reset":input.revokeSessions?"staff.sessions_revoked":input.unlock?"staff.unlock":"staff.update";
      await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action,entity:"user",entityId:user.id,before:JSON.stringify({name:user.name,role:user.role,isActive:user.isActive,totpEnabled:user.totpEnabled}),after:JSON.stringify({name:updated.name,role:updated.role,isActive:updated.isActive,totpEnabled:updated.totpEnabled,reason:input.reason,sessionRevoked:security})}});
    });
    return json({ ok: true });
  });
}
