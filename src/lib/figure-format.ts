import { money } from "./format";

export function formatFigure(value: string | number | null, unit: string) {
  if (value == null) return "Not recorded";
  if (typeof value === "string") return value;
  if (unit === "CAD") return money(value, true);
  const number = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 2 }).format(value);
  return `${number}${unit === "%" ? "%" : unit ? ` ${unit}` : ""}`;
}
