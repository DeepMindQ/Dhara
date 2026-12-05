// Opt-in, server-only deployment diagnostic. No public endpoint, no data
// changes, no credentials, URLs or raw error messages in logs.
// Remove the flag after the preview connectivity investigation.
const PREFIX = "[DHARA-NEON-PROBE]";
function log(stage: string, details: Record<string, string | number | boolean> = {}) {
  console.info(PREFIX, stage, JSON.stringify(details));
}

async function probeWebSocket(host: string) {
  const start = Date.now();
  if (typeof WebSocket === "undefined") {
    log("WSS_UNAVAILABLE");
    return;
  }
  await new Promise<void>((resolve) => {
    let socket: WebSocket;
    let done = false;
    let opened = false;
    let openedAt = 0;
    const finish = (stage: string, code?: number) => {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      log(stage, { elapsedMs: Date.now() - start, opened, ...(opened ? { openMs: Date.now() - openedAt } : {}), ...(code === undefined ? {} : { closeCode: code }) });
      try { socket?.close(); } catch { /* diagnostic cleanup only */ }
      resolve();
    };
    const timeout = setTimeout(() => finish(opened ? "WSS_OPEN_WINDOW_COMPLETE" : "WSS_TIMEOUT"), 8000);
    try {
      socket = new WebSocket("wss://" + host + "/v2");
      socket.addEventListener("open", () => {
        opened = true;
        openedAt = Date.now();
        log("WSS_HANDSHAKE_OK", { elapsedMs: openedAt - start });
      });
      socket.addEventListener("error", () => finish("WSS_ERROR"));
      socket.addEventListener("close", (event) => finish("WSS_CLOSED", event.code));
    } catch { finish("WSS_CONSTRUCTION_FAILED"); }
  });
}

async function probeHttps(connection: string, host: string) {
  const start = Date.now();
  try {
    const response = await fetch("https://api." + host.split(".").slice(1).join(".") + "/sql", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Neon-Connection-String": connection,
        "Neon-Raw-Text-Output": "true",
        "Neon-Array-Mode": "true",
      },
      body: JSON.stringify({ query: "SELECT 1 AS connectivity_probe", params: [] }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      log("HTTPS_SQL_REJECTED", { status: response.status, elapsedMs: Date.now() - start });
      await response.body?.cancel();
      return;
    }
    const result: { rows?: unknown[][] } = await response.json();
    log(String(result.rows?.[0]?.[0]) === "1" ? "HTTPS_SQL_OK" : "HTTPS_SQL_UNEXPECTED_RESULT", { elapsedMs: Date.now() - start });
  } catch {
    log("HTTPS_SQL_ERROR", { elapsedMs: Date.now() - start });
  }
}

async function probeAdapter() {
  const start = Date.now();
  try {
    const { db } = await import("./lib/db");
    const result = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const first = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
      const second = await tx.$queryRaw<{ pid: number; ready: boolean }[]>`SELECT pg_backend_pid() AS pid, (to_regclass('public."Product"') IS NOT NULL AND to_regclass('public."Setting"') IS NOT NULL) AS ready`;
      if (!first[0] || !second[0] || first[0].pid !== second[0].pid) throw new Error("Transaction session changed");
      return second[0].ready;
    }, { maxWait: 15000, timeout: 15000 });
    log("PRISMA_WSS_TRANSACTION_OK", { elapsedMs: Date.now() - start, schemaReady: result });
  } catch {
    log("PRISMA_WSS_TRANSACTION_FAILED", { elapsedMs: Date.now() - start });
  }
}

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" ||
      process.env.DHARA_BUILD_PHASE === "1" ||
      process.env.GODADDY_CONNECTIVITY_PROBE !== "true") return;
  const connection = process.env.DATABASE_URL;
  if (!connection) { log("DATABASE_URL_MISSING"); return; }
  try {
    const url = new URL(connection);
    // Accept only a Neon-owned database host, not arbitrary network targets.
    if (!["postgresql:", "postgres:"].includes(url.protocol) ||
        !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.neon\.tech$/i.test(url.hostname)) {
      log("INVALID_NEON_CONFIGURATION");
      return;
    }
    log("START");
    // Do not hold up the hosting health check. Both probes have bounded timeouts.
    void Promise.allSettled([probeWebSocket(url.hostname), probeHttps(connection, url.hostname), probeAdapter()])
      .then(() => log("COMPLETE"));
  } catch { log("INVALID_NEON_CONFIGURATION"); }
}
