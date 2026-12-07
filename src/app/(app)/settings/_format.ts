import type { Field } from "@/lib/settings-schema";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** How a stored setting reads in a list row: "5 years", "6:30–10:00", "13 Nov 2026". */
export function showField(f: Field, v: unknown): string {
  if (v == null || v === "") return f.kind === "number" && f.optional ? "Not set" : "Default";
  switch (f.kind) {
    case "number": {
      const n = typeof v === "number" ? v : Number(v);
      const s = Number.isFinite(n) ? n.toLocaleString("en-CA", { maximumFractionDigits: 6 }) : String(v);
      const unit = f.unit?.replace(/^\$ /, "");
      return f.unit === "$" ? `$${s}` : unit ? `${s} ${unit}` : s;
    }
    case "date": {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v));
      return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : String(v);
    }
    case "bool":
      return v === false ? "Off" : "On";
    case "choice":
      return f.options.find((o) => o.value === String(v))?.label ?? String(v);
    case "timeRange":
      return Array.isArray(v) ? `${v[0]}–${v[1]}` : String(v);
    default:
      return String(v);
  }
}
