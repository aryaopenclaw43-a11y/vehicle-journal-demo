/** Rules for "Select many" (Work Order 8, B2 item 28). Pure, so they are unit tested. */

/** One undo receipt holds at most twenty changes, so a bulk action takes at most twenty things. */
export const MAX_BULK = 20;

/** Only earnings and expenses can be removed from the Ledger's rows (a tip goes with its earnings entry). */
export const selectableKind = (kind: string) => kind === "earnings" || kind === "expenses";
export const rowId = (kind: string, key: string) => `${kind}:${key}`;

export function toggled<T>(set: ReadonlySet<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

/** Items from the first to the last of two clicked positions in a list, for shift-click ranges. */
export function between<T>(list: readonly T[], a: T, b: T): T[] {
  const i = list.indexOf(a);
  const j = list.indexOf(b);
  if (i < 0 || j < 0) return [b].filter((x) => list.includes(x));
  const [lo, hi] = i <= j ? [i, j] : [j, i];
  return list.slice(lo, hi + 1);
}

export type PairRow = { kind: string; key: string; pairs: { id: string; other: string }[] };

/** The duplicate pairs that selected rows belong to, each once, ready to be marked as checked ("keep both"). */
export function pairsToKeep(rows: readonly PairRow[]): { kind: string; key: string; other: string; id: string }[] {
  const seen = new Set<string>();
  const out: { kind: string; key: string; other: string; id: string }[] = [];
  for (const row of rows) {
    for (const pair of row.pairs) {
      if (seen.has(pair.id)) continue;
      seen.add(pair.id);
      out.push({ kind: row.kind, key: row.key, other: pair.other, id: pair.id });
    }
  }
  return out;
}

export const overLimit = (count: number) => count > MAX_BULK;
