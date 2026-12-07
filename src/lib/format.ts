const cad0 = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
const cad2 = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** $1,234 (or $12.34 under $100 when cents matter). Negative shows as −$12. */
export function money(n: number | null | undefined, cents = Math.abs(n ?? 0) < 100) {
  if (n == null || !Number.isFinite(n)) return "–";
  const s = (cents ? cad2 : cad0).format(Math.abs(n));
  return n < 0 ? `−${s}` : s;
}

export function km(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "–";
  return Math.round(n).toLocaleString("en-CA").replace("-", "−");
}

/** A range with an en dash, for example 12–18. Display only. */
export function span(a: number, b: number) {
  return `${km(a)}–${km(b)}`;
}

export function longDate(day: string | null | undefined) {
  if (!day) return "–";
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });
}
