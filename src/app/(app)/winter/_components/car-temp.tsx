"use client";

import { Stat } from "@/components/kit";
import { useLive } from "@/components/live/live-provider";
import { num, stateLabel } from "@/lib/car";

export function CarTemp() {
  const { snap } = useLive();
  const t = num(snap?.values.outside_temp?.value);
  const inside = num(snap?.values.inside_temp?.value);
  return (
    <Stat
      label="Car sensor"
      value={t == null ? "–" : `${Math.round(t)}`.replace("-", "−")}
      unit={t == null ? undefined : "°C"}
      note={`${inside != null ? `Cabin ${Math.round(inside)} °C · ` : ""}${stateLabel(snap?.values.state?.value)}, last reading`}
    />
  );
}
