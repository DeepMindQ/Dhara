// Address book CRUD (Section 1): add, edit, delete, default selection.
import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";
import { z } from "zod";

const addressSchema = z.object({
  label: z.enum(["Home", "Office", "Other"]).default("Home"),
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/),
  line1: z.string().trim().min(5).max(200),
  line2: z.string().trim().max(200).optional().or(z.literal("")),
  city: z.string().trim().min(2).max(60),
  state: z.string().trim().max(60).optional().or(z.literal("")),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/),
  isDefault: z.boolean().default(false),
});

export async function GET() {
  return guarded(async () => {
    const user = await requireUser();
    const addresses = await db.address.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });
    return json({ addresses });
  });
}

export async function POST(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const parsed = addressSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Please check the address fields" }, 400);
    const data = parsed.data;
    const address=await db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${user.id} FOR UPDATE`;
      const count=await tx.address.count({where:{userId:user.id}});
      if(count>=50)throw json({error:"Address book limit reached"},409);
      const existingDefault=await tx.address.findFirst({where:{userId:user.id,isDefault:true}});
      const isDefault=data.isDefault||!existingDefault;
      if(isDefault)await tx.address.updateMany({where:{userId:user.id,isDefault:true},data:{isDefault:false}});
      return tx.address.create({
      data: {
        userId: user.id,
        label: data.label,
        name: data.name,
        phone: data.phone,
        line1: data.line1,
        line2: data.line2 || null,
        city: data.city,
        state: data.state || null,
        pincode: data.pincode,
        isDefault,
      },
    });
    });
    await audit(user, "address.create", "address", address.id);
    return json({ address }, 201);
  });
}
