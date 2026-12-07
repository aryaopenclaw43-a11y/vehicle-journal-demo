"use client";

import { Receipt, Sheet } from "@/components/kit";

export type Tire = { key: "fl" | "fr" | "rl" | "rr"; name: string; bar: number; warn: boolean };

export const BAR_TO_PSI = 14.5038;

export function formatPressure(bar: number | null, units: "psi" | "bar") {
  if (bar == null || !Number.isFinite(bar)) return "—";
  return units === "bar" ? `${bar.toFixed(2)} bar` : `${Math.round(bar * BAR_TO_PSI)} psi`;
}

/** The four pressures, larger, with the low-pressure line they are compared to. Opened from the Tires panel. */
export function TireSheet({ open, onOpenChange, tires, lowBar }: { open: boolean; onOpenChange: (o: boolean) => void; tires: Tire[]; lowBar: number }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Tire pressures">
      <div className="flex flex-col gap-3">
        <Receipt
          rows={tires.map((t) => ({
            label: t.name,
            value: `${formatPressure(t.bar, "psi")} · ${formatPressure(t.bar, "bar")}${t.bar < lowBar || t.warn ? " · low" : ""}`,
          }))}
        />
        <p className="t-footnote text-text-2">
          The alert shows below {Math.round(lowBar * BAR_TO_PSI)} psi ({lowBar.toFixed(2)} bar), or when the car reports a soft warning. Recommended is 42 psi when cold. Cold weather lowers pressure.
        </p>
      </div>
    </Sheet>
  );
}
