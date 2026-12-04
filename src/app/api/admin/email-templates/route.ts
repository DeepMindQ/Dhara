// Email template management (Communications settings, Super Admin):
// list templates, edit subject/body/active state. Templates use {{var}}
// substitution; variables are documented per key.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { audit } from "@/lib/server/audit";
import { DEFAULT_EMAIL_TEMPLATES } from "@/lib/server/email";
import { z } from "zod";

export async function GET() {
  return guarded(async () => {
    await requireRole("settings", "view");
    const rows = await db.emailTemplate.findMany({ orderBy: { key: "asc" } });
    const defaults = DEFAULT_EMAIL_TEMPLATES.map((d) => ({ ...d, active: true }));
    const known = new Set(rows.map((r) => r.key));
    const merged = [...rows, ...defaults.filter((d) => !known.has(d.key))];
    return json({ templates: merged });
  });
}

const patchSchema = z.object({
  key: z.string().min(1),
  name: z.string().trim().min(2).max(80).optional(),
  subject: z.string().trim().min(3).max(200),
  body: z.string().trim().min(10),
  active: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("settings", "manage");
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Check the template fields" }, 400);
    const input = parsed.data;

    const existing = await db.emailTemplate.findUnique({ where: { key: input.key } });
    const fallback = DEFAULT_EMAIL_TEMPLATES.find((d) => d.key === input.key);
    if (!existing && !fallback) return json({ error: "Unknown template" }, 404);

    const template = await db.emailTemplate.upsert({
      where: { key: input.key },
      update: {
        subject: input.subject,
        body: input.body,
        ...(input.name ? { name: input.name } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
      },
      create: {
        key: input.key,
        name: input.name ?? fallback?.name ?? input.key,
        subject: input.subject,
        body: input.body,
        active: input.active ?? true,
      },
    });
    await audit(actor, "email_template.update", "emailTemplate", template.key, {
      before: existing ? { subject: existing.subject, active: existing.active } : null,
      after: { subject: input.subject, active: template.active },
    });
    return json({ template });
  });
}
