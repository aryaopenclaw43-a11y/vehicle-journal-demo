"use client";

import { Card } from "@/components/kit/card";
import { Dial } from "@/components/kit/dial";
import { InfoButton } from "@/components/kit";
import { useLive } from "@/components/live/live-provider";
import { num } from "@/lib/car";

const WIN = new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "2-digit", hour12: false, timeZone: "UTC" });
const mins = (d: Date) => {
  const [h, m] = WIN.format(d).split(":").map(Number);
  return (h % 24) * 60 + m;
};
const clock = (m: number) => {
  const h = Math.floor(m / 60) % 24;
  return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "a.m." : "p.m."}`;
};
const hm = (m: number) => (m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h${Math.round(m % 60) ? ` ${Math.round(m % 60)} min` : ""}`);

/**
 * G3 (11): while plugged in, a 12-hour dial with two hands: when the charge reaches its limit (from the car's own time to full)
 * and the usual first drive of tomorrow's weekday. One sentence says how much slack there is. Shows nothing when unplugged.
 */
export function ChargeBy({ firstDrive, preview }: { firstDrive: number | null; preview?: boolean }) {
  const { snap } = useLive();
  const v = (k: string) => (preview ? { plugged_in: "true", time_to_full_charge: "2.2" }[k] : undefined) ?? snap?.values[k]?.value;
  if (v("plugged_in") !== "true") return null;
  const toFull = num(v("time_to_full_charge"));
  const done = toFull != null && toFull > 0 ? mins(new Date(Date.now() + toFull * 3_600_000)) : null;
  const dial = (m: number) => ((m % 720) + 720) % 720 / 720;
  let sentence = "The car is plugged in.";
  if (done != null && firstDrive != null) {
    // Both as minutes after midnight; if the drive is "earlier" than the finish, it is tomorrow morning.
    const gap = (firstDrive - done + 1440) % 1440;
    sentence = gap < 1 ? "Ready right when you usually leave." : `Ready ${hm(gap)} before you usually leave.`;
  } else if (done != null) sentence = `Reaches the limit around ${clock(done)}.`;
  return (
    <Card
      title="Charge by"
      info={
        <InfoButton title="Charge-by clock">
          <p>The long gold hand is when the charge reaches its limit, from the time to full the car reports. The thin blue hand is your usual first drive on tomorrow's weekday (the median of the last 8). The dial shows 12 hours.</p>
        </InfoButton>
      }
    >
      <Dial
        value={done != null ? dial(done) : 0}
        hand2={firstDrive != null ? dial(firstDrive) : null}
        center={<p className="t-subhead figure">{done != null ? clock(done) : "–"}</p>}
        caption={sentence}
        label={`Charge reaches its limit ${done != null ? `at ${clock(done)}` : "at an unknown time"}${firstDrive != null ? `. Usual first drive ${clock(firstDrive)}` : ""}. ${sentence}`}
        size={150}
        className="mx-auto"
      />
    </Card>
  );
}
