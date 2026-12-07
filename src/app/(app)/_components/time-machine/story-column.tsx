"use client";

import { kinds, type TimelineSegment } from "@/lib/timeline";

const unit = (n: number, d = 0) => n.toLocaleString("en-CA", { minimumFractionDigits: d, maximumFractionDigits: d });
const clock = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds / 60));
  const hour = Math.floor(total / 60) % 24;
  return `${hour % 12 || 12}:${String(total % 60).padStart(2, "0")} ${hour < 12 ? "a.m." : "p.m."}`;
};
const span = (sec: number) => {
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`;
};

/** One short line for a segment of the day, or null when it is not worth a line (short parks and sleep). */
export function storyLine(s: TimelineSegment, privacy: boolean): { title: string; note: string } | null {
  if (s.kind !== "gap" && s.end - s.start < 60) return null;
  const where = !privacy && s.place ? s.place : null;
  if (s.kind === "drive") {
    const tag = s.tag === "uber" ? "Uber" : s.tag === "family" ? "Family" : s.tag === "personal" ? "Personal" : "Drive";
    const earned = s.tag === "uber" && s.uber > 0 ? ` · $${unit(s.uber, 0)}` : "";
    return { title: `${tag}${earned}`, note: `${unit(s.km, 1)} km · ${span(s.end - s.start)}` };
  }
  if (s.kind === "charge") {
    const gained = s.startBattery != null && s.endBattery != null ? ` · +${unit(Math.max(0, s.endBattery - s.startBattery))}%` : "";
    return { title: `Charging${where ? ` at ${where}` : ""}${gained}`, note: `${unit(s.kwh, 1)} kWh${s.cost > 0 ? ` · $${unit(s.cost, 2)}` : ""}` };
  }
  if (s.kind === "parked" && s.end - s.start >= 3600 && where) return { title: `Parked at ${where}`, note: span(s.end - s.start) };
  if (s.kind === "gap") return { title: "No data", note: span(s.end - s.start) };
  return null;
}

/**
 * E2: the day as a short list of moments. A tap moves the clock to that moment. The line for the moment the clock is
 * in is marked. Place names are left out in privacy mode.
 */
export function StoryColumn({ segments, seconds, privacy, onSeek }: { segments: TimelineSegment[]; seconds: number; privacy: boolean; onSeek: (t: number) => void }) {
  const lines = segments.flatMap((s) => {
    const l = storyLine(s, privacy);
    return l ? [{ s, ...l }] : [];
  });
  if (!lines.length) return <p className="t-footnote text-text-2">Nothing recorded for this day.</p>;
  return (
    <ol aria-label="Story of the day" className="grid gap-1">
      {lines.map(({ s, title, note }) => {
        const here = seconds >= s.start && seconds < s.end;
        return (
          <li key={`${s.kind}-${s.start}`}>
            <button
              type="button"
              aria-current={here ? "step" : undefined}
              onClick={() => onSeek(s.start)}
              className={`press flex min-h-11 w-full items-start gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-surface-2 ${here ? "bg-surface-2" : ""}`}
            >
              <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: kinds[s.kind].color }} aria-hidden="true" />
              <span className="w-[4.6rem] shrink-0 text-sm text-text-2 tabular-nums">{clock(s.start)}</span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm ${s.kind === "gap" ? "text-text-2" : "font-semibold"}`}>{title}</span>
                <span className="t-footnote block text-text-2">{note}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
