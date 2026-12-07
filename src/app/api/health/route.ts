import { read, write } from "@/server/db";
import { snapshot } from "@/server/live";

export const dynamic = "force-dynamic";

// Used by the Docker health check and the watchdog.
export async function GET() {
  const out: Record<string, unknown> = { ok: true };
  try {
    await read("select 1");
    out.dbRead = true;
  } catch {
    out.ok = false;
    out.dbRead = false;
  }
  try {
    await write("select 1");
    out.dbWrite = true;
  } catch {
    out.ok = false;
    out.dbWrite = false;
  }
  out.simulatedFeed = snapshot().connected;
  return Response.json(out, { status: out.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
