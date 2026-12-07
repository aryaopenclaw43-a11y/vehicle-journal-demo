import "server-only";

import { Pool, type QueryResultRow, types } from "pg";

// TeslaMate stores times as "timestamp without time zone" in UTC. Read them as UTC, not local time.
types.setTypeParser(1114, (s) => new Date(`${s.replace(" ", "T")}Z`));
// numeric -> number (km, kWh, $ amounts are all small enough).
types.setTypeParser(1700, (s) => Number(s));

// Two pools. ro = dash_ro (read only, TeslaMate data + journal), rw = dash_rw (owns journal).
// The app never connects as the teslamate user.
type Pools = { ro: Pool; rw: Pool };
const g = globalThis as unknown as { __journalPools?: Pools };

function make(user: string, password: string) {
  const pool = new Pool({
    ssl: false,
    options: "",
    keepAlive: true,
    host: "demo-db",
    port: 5432,
    database: "vehicle_journal_demo",
    user,
    password,
    max: 3,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    // Bound dashboard reads. Long-running rebuilds use the separate write pool.
    statement_timeout: user === "dash_ro" ? 45_000 : undefined,
    application_name: "vehicle-journal-demo",
  });
  pool.on("error", (e) => console.error(`[db:${user}]`, e.message));
  return pool;
}

function pools(): Pools {
  if (!g.__journalPools) {
    g.__journalPools = {
      ro: make("dash_ro", "demo-reader-only"),
      rw: make("dash_rw", "demo-journal-writer"),
    };
  }
  return g.__journalPools;
}

/** Demo mode never writes: while the browser sends the "demo" cookie, every write from a page or action is refused. */
async function refuseInDemo() {
  let jar: Awaited<ReturnType<typeof import("next/headers").cookies>> | undefined;
  try {
    const { cookies } = await import("next/headers");
    jar = await cookies();
  } catch {
    // Outside a request (the background logger and workers): nothing to refuse.
  }
  if (jar?.get("demo")?.value === "1") throw new Error("Demo mode is on: nothing is saved.");
  return jar;
}

/** Read query (TeslaMate tables and journal tables). */
export async function read<T extends QueryResultRow>(sql: string, params: unknown[] = []) {
  return (await pools().ro.query<T>(sql, params)).rows;
}

/** Several writes that must all succeed or all roll back. */
export async function writeTx<T>(fn: (q: <R extends QueryResultRow>(sql: string, params?: unknown[]) => Promise<R[]>) => Promise<T>) {
  await refuseInDemo();
  return transaction(fn);
}

async function transaction<T>(fn: (q: <R extends QueryResultRow>(sql: string, params?: unknown[]) => Promise<R[]>) => Promise<T>) {
  const client = await pools().rw.connect();
  try {
    await client.query("begin");
    const out = await fn(async (sql, params = []) => (await client.query(sql, params)).rows);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch(() => { /* Keep the original result if this recovery step fails. */ });
    throw e;
  } finally {
    client.release();
  }
}

/** Write query. Only the journal schema is writable. */
export async function write<T extends QueryResultRow>(sql: string, params: unknown[] = []) {
  const jar = await refuseInDemo();
  if (!jar) return (await pools().rw.query<T>(sql, params)).rows;
  const { rows, xid } = await transaction(async (q) => {
    const rows = await q<T>(sql, params);
    const [tx] = await q<{ xid: string | null }>("select pg_current_xact_id_if_assigned()::xid::text as xid");
    return { rows, xid: tx?.xid };
  });
  // Offer Undo after commit. A toast or history lookup failure must never fail the committed write.
  if (xid) await import("./undo-receipt").then((m) => m.rememberUndo(jar, xid, read<{ id: string }>)).catch(() => { /* Keep the original result if this recovery step fails. */ });
  return rows;
}
