import { read } from "./db";


/** A cheap "is there a row with this id" check, used by the proxy to answer a real 404 before any page streams. */
export async function rowExists(kind: "drive" | "charge", id: number): Promise<boolean> {
  try {
    const rows =
      kind === "drive"
        ? await read<{ ok: number }>("select 1 as ok from drives where id = $1 limit 1", [id])
        : await read<{ ok: number }>("select 1 as ok from charging_processes where id = $1 limit 1", [id]);
    return rows.length > 0;
  } catch {
    // If the database is unreachable, let the page decide (it shows its own error).
    return true;
  }
}
