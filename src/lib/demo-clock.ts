const MINUTE_MS = 60_000;
const DAY_MINUTES = 24 * 60;
const DEMO_LOCATION_CLOCK = new Intl.DateTimeFormat("en-CA", {
  timeZone: "UTC",
  hour: "numeric",
  minute: "numeric",
  hourCycle: "h23",
});

/** Read the Demo region time from the server's timezone files. */
export function roomClock(now = Date.now()) {
  const parts = DEMO_LOCATION_CLOCK.formatToParts(now);
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  return { now, minuteOfDay: hour * 60 + minute };
}

/** Advance the server's clock without relying on the browser's timezone files. */
export function roomTime(at: number, clock: ReturnType<typeof roomClock>) {
  const elapsed = Math.floor(at / MINUTE_MS) - Math.floor(clock.now / MINUTE_MS);
  const minuteOfDay = (clock.minuteOfDay + elapsed % DAY_MINUTES + DAY_MINUTES) % DAY_MINUTES;
  const hour = Math.floor(minuteOfDay / 60);
  const minute = String(minuteOfDay % 60).padStart(2, "0");
  return { hour, hourMinute: `${String(hour).padStart(2, "0")}:${minute}`, label: `${hour % 12 || 12}:${minute} ${hour < 12 ? "a.m." : "p.m."}` };
}
