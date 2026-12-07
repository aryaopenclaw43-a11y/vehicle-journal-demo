import "server-only";

import { compareLedgerMonths, compareSnapshots, duplicatePairs } from "@/lib/audit-books";

import type { AuditRow } from "./audit";
import { read } from "./db";
import { getLedger } from "./entries";
import { currentFigures, figures } from "./figures/registry";
import { today } from "./journal-data";
import { getMoneyPage } from "./money";

const cad = (n: number) => `$${n.toFixed(2)}`;

/** 1. The Ledger's earnings per month against the Money page's Uber per month. */
async function ledgerMonths(): Promise<AuditRow> {
  const [ledger, page] = await Promise.all([getLedger(), getMoneyPage()]);
  const byMonth: Record<string, number> = {};
  for (const row of ledger.rows) {
    if (row.kind !== "earnings" || !row.monthly) continue;
    for (const [month, amount] of Object.entries(row.monthly)) byMonth[month] = (byMonth[month] ?? 0) + amount;
  }
  const { compared, mismatches, unlisted } = compareLedgerMonths(byMonth, page.months.map((m) => ({ month: m.month, uber: m.uber })), today().slice(0, 7), page.home.goal.start.slice(0, 7));
  const label = "Ledger month totals against the Money page";
  const note = unlisted.length ? ` ${unlisted.length} month${unlisted.length === 1 ? "" : "s"} with earnings (${unlisted.slice(0, 3).join(", ")}) could not be compared, because the Money page lists only months with driving days.` : "";
  if (compared === 0) return { id: "ledger-months", label, status: "info", detail: `No completed month after the goal's first month can be compared yet.${note}` };
  if (!mismatches.length) return { id: "ledger-months", label, status: "ok", detail: `${compared} completed month${compared === 1 ? "" : "s"} checked: the Ledger's Uber earnings add up to the Money page's figure to the cent.${note}`, href: "/money/entries" };
  return {
    id: "ledger-months", label, status: "check", href: "/money/entries",
    detail: `${mismatches.length} of ${compared} completed months differ: ${mismatches.slice(0, 3).map((m) => `${m.month} Ledger ${cad(m.ledger)}, Money page ${cad(m.money)}`).join("; ")}${mismatches.length > 3 ? ` and ${mismatches.length - 3} more` : ""}.${note}`,
  };
}

/** 2. Today's saved figure snapshots against the figures as they compute now. */
async function figureHistory(): Promise<AuditRow> {
  const label = "Figure history against today's values";
  const stored = await read<{ figure_id: string; value: unknown; age: number }>(
    "select figure_id, value, extract(epoch from (now() - captured_at)) / 60 as age from journal.figure_history where day = $1::date and source = 'snapshot'", [today()],
  );
  const numeric = stored.flatMap((r) => (typeof r.value === "number" ? [{ ...r, value: r.value }] : []));
  if (!numeric.length) return { id: "figure-history", label, status: "info", detail: "No figure snapshot has been saved today yet, so there is nothing to compare." };
  const now = new Map((await currentFigures(figures.filter((f) => numeric.some((r) => r.figure_id === f.id)))).map((f) => [f.id, f.value]));
  const rows = numeric.flatMap((r) => {
    const current = now.get(r.figure_id);
    return typeof current === "number" ? [{ id: r.figure_id, stored: r.value, current, ageMinutes: Number(r.age) }] : [];
  });
  const { matching, mismatched, moved } = compareSnapshots(rows);
  const name = (id: string) => figures.find((f) => f.id === id)?.label ?? id;
  if (mismatched.length) {
    return { id: "figure-history", label, status: "check", href: "/figures", detail: `${mismatched.length} figure${mismatched.length === 1 ? "" : "s"} saved in the last ten minutes no longer match: ${mismatched.slice(0, 3).map((r) => `${name(r.id)} saved ${Number(r.stored.toFixed(2))}, now ${Number(r.current.toFixed(2))}`).join("; ")}.` };
  }
  return {
    id: "figure-history", label, status: "ok", href: "/figures",
    detail: `${matching} of ${rows.length} figures match their saved snapshot.${moved.length ? ` ${moved.length} moved since their snapshot was saved earlier today, which is normal.` : ""}`,
  };
}

/** 3. Possible duplicate Ledger entries nobody has reviewed. */
async function ledgerDuplicates(): Promise<AuditRow> {
  const label = "Duplicate Ledger entries waiting for review";
  const { rows } = await getLedger();
  const pairs = duplicatePairs(rows.filter((row) => row.duplicates.length > 0).length);
  return pairs === 0
    ? { id: "ledger-duplicates", label, status: "ok", detail: "No two Ledger entries look alike without having been reviewed." }
    : { id: "ledger-duplicates", label, status: "check", href: "/money/entries", detail: `${pairs} possible duplicate pair${pairs === 1 ? "" : "s"} in the Ledger. Open the Ledger to keep both or delete one.` };
}

/** The three checks that were listed as not compared. A check that cannot run says so instead of showing green. */
export async function bookChecks(): Promise<AuditRow[]> {
  const checks: [string, string, () => Promise<AuditRow>][] = [
    ["ledger-months", "Ledger month totals against the Money page", ledgerMonths],
    ["figure-history", "Figure history against today's values", figureHistory],
    ["ledger-duplicates", "Duplicate Ledger entries waiting for review", ledgerDuplicates],
  ];
  return Promise.all(checks.map(([id, label, run]) => run().catch((): AuditRow => ({ id, label, status: "info", detail: "This check could not run just now." }))));
}
