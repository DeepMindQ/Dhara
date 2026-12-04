// Super Admin provisioning CLI (production-safe bootstrap).
//
//   bun scripts/provision-super-admin.ts            → prints a one-time setup URL
//   bun scripts/provision-super-admin.ts --force    → works even when a super admin exists (recovery)
//   bun scripts/provision-super-admin.ts --disable-2fa <email>
//                                                    → recovery: disable 2FA for a staff account
//
// The token is valid for 24 hours, single-use, stored only as a SHA-256 hash.
// No default credentials are ever created in production.
import { createHash, randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const KEY = "provision-super-admin";

async function main() {
  const args = process.argv.slice(2);

  if (args[0] === "--disable-2fa") {
    const email = args[1];
    if (!email) throw new Error("Usage: --disable-2fa <email>");
    const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) throw new Error(`No user with email ${email}`);
    if (!["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"].includes(user.role))
      throw new Error(`${email} is not a staff account`);
    await db.user.update({
      where: { id: user.id },
      data: { totpEnabled: false, totpSecret: null,totpLastStep:-1,sessionEpoch:{increment:1} },
    });
    console.log(`✓ 2FA disabled for ${email} — existing sessions revoked; staff must complete MFA enrollment before accessing the workspace.`);
    return;
  }

  const force = args.includes("--force");
  const existing = await db.user.findFirst({ where: { role: "SUPER_ADMIN" } });
  if (existing && !force) {
    console.log("A SUPER_ADMIN already exists.");
    console.log(`  → ${existing.email}`);
    console.log("  Recovery options:");
    console.log("  · re-run with --force to issue a new provisioning link");
    console.log(`  · re-run with --disable-2fa ${existing.email} if locked out of 2FA`);
    return;
  }

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 24 * 3600 * 1000);
  await db.setting.upsert({
    where: { key: KEY },
    update: {
      value: JSON.stringify({
        tokenHash: createHash("sha256").update(token).digest("hex"),
        expiresAt: expiresAt.toISOString(),
        force,
      }),
    },
    create: {
      key: KEY,
      value: JSON.stringify({
        tokenHash: createHash("sha256").update(token).digest("hex"),
        expiresAt: expiresAt.toISOString(),
        force,
      }),
    },
  });

  console.log("──────────────────────────────────────────────────────────");
  console.log("Super Admin provisioning link (valid 24 h, single use):");
  console.log("");
  console.log(`  /admin/setup?token=${token}`);
  console.log("");
  console.log("Append your site URL, e.g.");
  console.log(`  https://dharanatural.com/admin/setup?token=${token}`);
  console.log("──────────────────────────────────────────────────────────");
  if (existing && force) {
    console.log(`NOTE: --force — completing this link rotates the super admin (${existing.email} stays active).`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
