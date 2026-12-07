"use client";

import { MiniTrail } from "@/components/mini-trail";
import { Signature } from "@/components/route-signature";
import { useDiscreet } from "@/lib/motion-pref";
import type { RouteMark } from "@/lib/route-signature";

const TAG: Record<string, string> = { uber: "Uber", family: "Family", personal: "Personal" };
const short = (p: string | null) => (p ? p.split(",")[0] : "Unknown place");

/** Adds minutes to a "8:10 a.m." style time of day and returns the same style. */
export function arrival(time: string, minutes: number) {
  const m = /^(\d{1,2}):(\d{2})\s*([ap])/i.exec(time.replace(/\./g, ""));
  if (!m) return "";
  let h = Number(m[1]) % 12;
  if (m[3].toLowerCase() === "p") h += 12;
  const total = (h * 60 + Number(m[2]) + Math.round(minutes)) % 1440;
  const hh = Math.floor(total / 60);
  return `${hh % 12 || 12}:${String(total % 60).padStart(2, "0")} ${hh < 12 ? "a.m." : "p.m."}`;
}

/**
 * G5 (20): a drive as a boarding-pass ticket. From and to in large type, departure and arrival times, km and kWh, the tag as
 * the "class", a perforated edge, and a small trail picture of the route as the "barcode".
 */
export function DriveTicket({ id, from, to, time, minutes, km, whKm, tag, mark, className }: { id: number; from: string | null; to: string | null; time: string; minutes: number; km: number; whKm: number | null; tag: string | null; mark?: RouteMark; className?: string }) {
  const discreet = useDiscreet();
  const kwh = whKm != null ? (whKm * km) / 1000 : null;
  return (
    <div className={`ticket relative flex min-w-0 items-stretch ${className ?? ""}`}>
      <div className="min-w-0 flex-1 py-1">
        <p className="t-title-2 break-words" data-private>
          {short(from)} <span className="whitespace-nowrap">→ {short(to)}</span>
        </p>
        <p className="t-subhead mt-1 text-text-2 tabular-nums">
          {time}
          {arrival(time, minutes) ? ` → ${arrival(time, minutes)}` : ""} · {minutes} min
        </p>
        <p className="t-subhead tabular-nums">
          {km.toFixed(1)} km{kwh != null ? ` · ${kwh.toFixed(1)} kWh` : ""}
          <span className="t-caption ml-2 rounded-full border px-2 py-0.5 tracking-wide uppercase">{tag ? (TAG[tag] ?? tag) : "Untagged"}</span>
        </p>
      </div>
      <div aria-hidden="true" className="ticket-perf mx-3 w-px shrink-0" />
      {!discreet && <div data-private className="grid shrink-0 place-items-center">
        {mark ? <Signature mark={mark} /> : <MiniTrail driveId={id} lazy className="size-16 rounded-lg bg-black" />}
      </div>}
    </div>
  );
}
