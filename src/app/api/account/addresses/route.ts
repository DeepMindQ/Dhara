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
  pincode: z.string().trim().regex(/^\d{6}$/),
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
    if (data.isDefault) {
      await db.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
    } else {
      const count = await db.address.count({ where: { userId: user.id } });
      if (count === 0) data.isDefault = true;
    }
    const address = await db.address.create({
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
        isDefault: data.isDefault,
      },
    });
    await audit(user, "address.create", "address", address.id);
    return json({ address }, 201);
  });
}
