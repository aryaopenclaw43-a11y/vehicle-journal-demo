import "server-only";

import type { cookies } from "next/headers";

import { openUndo, sealUndo } from "./undo-token";

export const UNDOABLE: Record<string, string> = {
  charge_costs: "charging_process_id",
  place_prices: "address_id",
  home_energy: "id",
  drive_tags: "drive_id",
  drive_place_overrides: "drive_id",
  drive_notes: "drive_id",
  tag_rules: "id",
  notes: "id",
  service_items: "id",
  uber_earnings: "id",
  expenses: "id",
  renewals: "id",
  budgets: "category",
  value_estimates: "id",
  price_history: "id",
  shifts: "id",
  settings: "key",
};

/** Only offer log rows inserted by this committed write's transaction. */
export async function rememberUndo(jar: Awaited<ReturnType<typeof cookies>>, xid: string, read: (sql: string, params: unknown[]) => Promise<{ id: string }[]>): Promise<void> {
  try {
    const rows = await read(
      "select id::text from journal.activity_log where at >= now() - interval '15 minutes' and xmin = $2::xid and op in ('UPDATE', 'DELETE') and undone_at is null and tbl = any($1::text[]) order by id desc limit 20",
      [Object.keys(UNDOABLE), xid],
    );
    if (!rows.length) return;
    const have = openUndo(jar.get("undo")?.value ?? "", false);
    const ids = [...new Set([...rows.map((r) => r.id), ...have])].slice(0, 20);
    jar.set("undo", sealUndo(ids), { path: "/", maxAge: 30, sameSite: "strict", httpOnly: false });
  } catch {
    // Setting a cookie is not allowed while a page renders; that is fine, there is nothing to undo there.
  }
}
