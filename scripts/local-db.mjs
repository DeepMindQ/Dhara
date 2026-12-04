// Only disposable PostgreSQL development databases may use these commands.
// Production will use checked-in migrations (M2).
import { spawnSync } from "node:child_process";
const args = {
  push: ["db", "push"],
  migrate: ["migrate", "dev"],
  reset: ["migrate", "reset"],
};
const command = process.argv[2];
if (!Object.hasOwn(args, command) ||
    !["development", "test"].includes(process.env.NODE_ENV ?? "") ||
    !/^postgresql:\/\/dhara_ci:dhara_ci@(?:127\.0\.0\.1|localhost):5432\/dhara_(?:ci|test)(?:\?schema=public)?$/.test(process.env.DATABASE_URL ?? "") ||
    process.env.ALLOW_LOCAL_DB_MUTATION !== "1") {
  console.error("Blocked: set NODE_ENV=development or test, DATABASE_URL=postgresql://dhara_ci:dhara_ci@127.0.0.1:5432/dhara_test, ALLOW_LOCAL_DB_MUTATION=1. Never point this command at production.");
  process.exit(1);
}
const result = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", ...args[command]], { stdio: "inherit", env: process.env });
process.exit(result.status ?? 1);
