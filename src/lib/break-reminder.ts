// The break reminder rule, kept pure so it can be tested. Work order 6, B2.

export type Run = { minutes: number; endedAt: number };

/** Continuous driving: drives whose gaps are under ten minutes are one stretch. Returns the latest stretch. */
export function latestRun(drives: { start: number; end: number; minutes: number }[]): Run | null {
  let run: Run | null = null;
  for (const d of [...drives].sort((a, b) => a.start - b.start)) {
    if (run && d.start - run.endedAt < 10 * 60_000) run = { minutes: run.minutes + d.minutes, endedAt: d.end };
    else run = { minutes: d.minutes, endedAt: d.end };
  }
  return run;
}

/** Shown only when switched on, after the set length, while the car is parked and was seen to be, within ten minutes of the stretch ending, and not yet tapped. */
export function breakVisible(o: { on: boolean; run: Run | null; after: number; moving: boolean; speedKnown: boolean; now: number; dismissedRun: number | null }) {
  if (!o.on || !o.run || o.moving || !o.speedKnown) return false;
  return o.run.minutes >= o.after && o.now - o.run.endedAt < 10 * 60_000 && o.dismissedRun !== o.run.endedAt;
}
