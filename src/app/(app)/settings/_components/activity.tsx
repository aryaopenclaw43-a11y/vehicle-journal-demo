import { History } from "lucide-react";

import { EmptyState } from "@/components/kit";
import { List, Row } from "@/components/kit/list";
import { read } from "@/server/db";
import { TZ } from "@/server/journal-data";

// S5: everything changed through the dashboard, newest first. Kept for one year.

type Entry = { id: number; at: Date; tbl: string; op: "INSERT" | "UPDATE" | "DELETE"; old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null; undone_at: Date | null };

const NAMES: Record<string, string> = {
  charge_costs: "Charging cost",
  place_prices: "Place price",
  home_energy: "Home energy reading",
  drive_tags: "Drive tag",
  drive_notes: "Drive note",
  drive_photos: "Drive photo",
  expense_photos: "Receipt photo",
  tag_rules: "Tag rule",
  notes: "Note",
  service_items: "Service item",
  service_log: "Service record",
  uber_earnings: "Uber earnings",
  expenses: "Expense",
  renewals: "Renewal",
  budgets: "Budget",
  value_estimates: "Car value",
  price_history: "Price",
  shifts: "Shift",
  settings: "Setting",
};
const VERB = { INSERT: "Added", UPDATE: "Changed", DELETE: "Removed" } as const;
// Bookkeeping columns that add nothing to the story, and file names stay out of the way.
const SKIP = new Set(["id", "created_at", "updated_at", "mime", "bytes"]);

const show = (v: unknown) => {
  const s = v == null ? "none" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.length > 40 ? `${s.slice(0, 37)}...` : s;
};

function detail(e: Entry): string {
  const a = e.old_data ?? {};
  const b = e.new_data ?? {};
  if (e.op === "UPDATE") {
    const keys = Object.keys(b).filter((k) => !SKIP.has(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    return keys.slice(0, 4).map((k) => `${k.replaceAll("_", " ")}: ${show(a[k])} to ${show(b[k])}`).join(" · ");
  }
  const row = e.op === "DELETE" ? a : b;
  return Object.entries(row)
    .filter(([k, v]) => !SKIP.has(k) && v != null && v !== "")
    .slice(0, 4)
    .map(([k, v]) => `${k.replaceAll("_", " ")}: ${show(v)}`)
    .join(" · ");
}

const when = (d: Date) => d.toLocaleString("en-CA", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ });

export async function ActivityLog() {
  let rows: Entry[] | null;
  try {
    rows = await read<Entry>("select id, at, tbl, op, old_data, new_data, undone_at from journal.activity_log order by id desc limit 150");
  } catch {
    rows = null;
  }
  if (rows == null) return <EmptyState>Could not read the activity log just now. Try again in a moment.</EmptyState>;
  if (!rows.length) return <EmptyState icon={History}>Nothing has been changed yet. Edits, deletes and new entries made on the dashboard will be listed here for a year.</EmptyState>;
  return (
    <List heading="Latest 150 changes" footer="Photo contents and secrets are never stored here. Changes older than one year are cleared automatically.">
      {rows.map((e) => (
        <Row key={e.id} label={`${VERB[e.op]} ${(NAMES[e.tbl] ?? e.tbl).toLowerCase()}${e.undone_at ? " (undone)" : ""}`} sub={detail(e) || undefined} value={when(e.at)} />
      ))}
    </List>
  );
}
