"use client";

import { cn } from "@/lib/cn";

export type Twin = { open: string[]; sentry: boolean; update: boolean; precondition: boolean };

/** Reads the live keys the car already sends. A key that is absent means "not on". */
export function readTwin(v: (k: string) => string | undefined): Twin {
  const on = (k: string) => v(k) === "true";
  const open: string[] = [];
  if (on("doors_open")) open.push("Door open");
  if (on("trunk_open")) open.push("Trunk open");
  if (on("frunk_open")) open.push("Front trunk open");
  if (on("windows_open")) open.push("Window open");
  return { open, sentry: on("sentry_mode"), update: on("update_available"), precondition: on("is_preconditioning") };
}

const SPOT: Record<string, [number, number]> = { "Door open": [50, 56], "Trunk open": [66, 52], "Front trunk open": [34, 56], "Window open": [44, 46] };

/**
 * G1 (3): the stage shows more of the car's state. An open door, trunk or window is an amber marker at that spot; Sentry is a
 * slow red scanning dot; a waiting software update is a blue pulse on the roof; preconditioning is a warm haze over the cabin.
 * Every marker carries a text label, so colour is never the only signal.
 */
export function TwinMarkers({ twin }: { twin: Twin }) {
  const labels = [...twin.open, ...(twin.sentry ? ["Sentry on"] : []), ...(twin.update ? ["Update waiting"] : []), ...(twin.precondition ? ["Preconditioning"] : [])];
  if (!labels.length) return null;
  const pill = "t-caption pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-full border bg-surface-1/85 px-2 py-0.5 font-semibold backdrop-blur-sm";
  return (
    <div role="status" aria-label={labels.join(", ")} className="pointer-events-none absolute inset-0 z-[1]">
      {twin.precondition && <div aria-hidden="true" className="twin-haze absolute" style={{ left: "38%", top: "34%", width: "24%", height: "26%" }} />}
      {twin.open.map((o) => (
        <span key={o} className="absolute" style={{ left: `${SPOT[o][0]}%`, top: `${SPOT[o][1]}%` }}>
          <span className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-warn ring-4 ring-warn/30" />
          <span className={cn(pill, "top-3 border-warn/50 text-warn")}>{o}</span>
        </span>
      ))}
      {twin.sentry && (
        <span className="absolute" style={{ left: "47%", top: "40%" }}>
          <span className="twin-scan absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-bad ring-4 ring-bad/30" />
          <span className={cn(pill, "-top-7 border-bad/50 text-bad")}>Sentry on</span>
        </span>
      )}
      {twin.update && (
        <span className="absolute" style={{ left: "52%", top: "30%" }}>
          <span className="twin-pulse absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-info" />
          <span className={cn(pill, "-top-7 border-info/50 text-info")}>Update waiting</span>
        </span>
      )}
      {twin.precondition && <span className={cn(pill, "border-warn/40 text-warn")} style={{ left: "50%", top: "62%" }}>Preconditioning</span>}
    </div>
  );
}
