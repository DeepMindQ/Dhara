// Dev/test Postgres server for the sandbox (and any machine without a system Postgres).
// Uses embedded-postgres binaries — no root needed. Persistent cluster in db/pgdata.
// Run detached:  setsid nohup bun scripts/pg-dev-server.ts > pg.log 2>&1 &
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";

const DIR = `${process.cwd()}/db/pgdata`;
const PORT = 5433;
const USER = "dhara";
const PASSWORD = "dhara";
const DB = "dhara";

const pg = new EmbeddedPostgres({
  databaseDir: DIR,
  user: USER,
  password: PASSWORD,
  port: PORT,
  persistent: true,
});

async function main() {
  const fresh = !existsSync(`${DIR}/PG_VERSION`);
  if (fresh) {
    await pg.initialise();
    console.log("[pg-dev] initialised new cluster at", DIR);
  }
  await pg.start();
  console.log(`[pg-dev] postgres listening on 127.0.0.1:${PORT}`);
  try {
    await pg.createDatabase(DB);
    console.log(`[pg-dev] database "${DB}" created`);
  } catch (e) {
    const msg = String(e);
    if (/already exists/i.test(msg)) console.log(`[pg-dev] database "${DB}" already exists`);
    else console.warn("[pg-dev] createDatabase:", msg);
  }
  console.log(`[pg-dev] ready — DATABASE_URL=postgresql://${USER}:***@127.0.0.1:${PORT}/${DB}`);
}

main().catch((e) => {
  console.error("[pg-dev] fatal:", e);
  process.exit(1);
});

// Keep the supervisor alive so the postgres child stays managed.
process.on("SIGTERM", async () => {
  try { await pg.stop(); } catch {}
  process.exit(0);
});
setInterval(() => {}, 1 << 30);
