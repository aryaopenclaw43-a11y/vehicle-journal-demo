/** Comparison rules for the three audit checks added to the nightly audit (Work Order 8, item 23). Pure, so they are unit tested. */

const MONEY_TOLERANCE = 0.01;

export type MonthMismatch = { month: string; ledger: number; money: number };

/**
 * Ledger earnings per month against the Money page's Uber per month. Only completed months are compared (the Money page cuts the
 * current month at today, the Ledger spreads an entry over its whole month), and the goal's first month is skipped because the Money page starts counting at the goal date.
 */
export function compareLedgerMonths(
  ledger: Record<string, number>,
  money: { month: string; uber: number }[],
  currentMonth: string,
  firstMonth: string,
): { compared: number; mismatches: MonthMismatch[]; unlisted: string[] } {
  const mismatches: MonthMismatch[] = [];
  let compared = 0;
  const listed = new Set(money.map((m) => m.month));
  for (const { month, uber } of money) {
    if (month >= currentMonth || month <= firstMonth) continue;
    compared++;
    const l = ledger[month] ?? 0;
    if (Math.abs(l - uber) > MONEY_TOLERANCE) mismatches.push({ month, ledger: l, money: uber });
  }
  // The Money page lists only months with driving days. Earnings in other months cannot be compared, and are said so, not skipped quietly.
  const unlisted = Object.keys(ledger).filter((m) => m < currentMonth && m > firstMonth && !listed.has(m) && Math.abs(ledger[m]) > MONEY_TOLERANCE).sort();
  return { compared, mismatches, unlisted };
}

export type SnapshotRow = { id: string; stored: number; current: number; ageMinutes: number };

/** A stored snapshot should equal the figure it was taken from. Within ten minutes of being taken it is a real mismatch; later, the figure may simply have moved. */
export function compareSnapshots(rows: SnapshotRow[]): { matching: number; mismatched: SnapshotRow[]; moved: SnapshotRow[] } {
  const differs = (r: SnapshotRow) => Math.abs(r.stored - r.current) > Math.max(0.01, Math.abs(r.stored) * 0.005);
  const mismatched: SnapshotRow[] = [];
  const moved: SnapshotRow[] = [];
  let matching = 0;
  for (const row of rows) {
    if (!differs(row)) matching++;
    else if (row.ageMinutes <= 10) mismatched.push(row);
    else moved.push(row);
  }
  return { matching, mismatched, moved };
}

/** Number of duplicate pairs from a count of rows that each list their unreviewed matches (each pair appears on two rows). */
export const duplicatePairs = (rowsWithMatches: number) => Math.ceil(rowsWithMatches / 2);
