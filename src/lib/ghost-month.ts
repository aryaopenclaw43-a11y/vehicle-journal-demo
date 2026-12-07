/**
 * Ghost period for monthly charts (Work Order 8, A2 item 10): each month's dashed marker is the value of the calendar month before it.
 * A month with no recorded predecessor gets null, which the chart words as "No comparable reading for this slot", never a neighbour from further back.
 */
export function previousMonthKey(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function previousByMonth(months: readonly string[], values: readonly (number | null)[]): (number | null)[] {
  const byMonth = new Map(months.map((m, i) => [m, values[i]] as const));
  return months.map((m) => byMonth.get(previousMonthKey(m)) ?? null);
}
