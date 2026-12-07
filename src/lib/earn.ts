// Earning insights from the owner's own shifts, with no database. Work order 6, B1.
// A day's earnings (entered for that day) are spread evenly over that day's shift hours. Nothing here feeds the loan, the
// jar or the planner.

export type ShiftIn = { id: number; start: number; end: number; km: number; paidKm: number | null };

export const BLOCKS = [
  { key: "morning", label: "Morning", from: 5, to: 11 },
  { key: "midday", label: "Midday", from: 11, to: 15 },
  { key: "afternoon", label: "Afternoon", from: 15, to: 18 },
  { key: "evening", label: "Evening", from: 18, to: 23 },
  { key: "late", label: "Late", from: 23, to: 5 },
] as const;
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const MIN_SHIFTS = 3;

export const blockIndex = (hour: number) => BLOCKS.findIndex((b) => (b.from < b.to ? hour >= b.from && hour < b.to : hour >= b.from || hour < b.to));

function parts(ms: number, tz: string) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, weekday: "short", hour: "numeric", hour12: false, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(ms));
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, dow: (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")) + 7) % 7, hour: Number(get("hour")) % 24 };
}
export const dayOfMs = (ms: number, tz: string) => parts(ms, tz).day;

/** Splits a shift at every local clock hour: [weekday 0=Monday, hour, hours spent]. */
export function chunks(s: ShiftIn, tz: string) {
  const out: { dow: number; hour: number; h: number }[] = [];
  let t = s.start;
  while (t < s.end) {
    const next = Math.min(s.end, (Math.floor(t / 3_600_000) + 1) * 3_600_000);
    const p = parts(t, tz);
    out.push({ dow: p.dow, hour: p.hour, h: (next - t) / 3_600_000 });
    t = next;
  }
  return out;
}

export type Cell = { hours: number; money: number; shifts: number; perHour: number | null; enough: boolean };

/** Dollars per hour by weekday and time block, from shifts whose day has earnings entered. */
export function bestHours(shifts: ShiftIn[], dayEarnings: Map<string, number>, tz: string) {
  const dayHours = new Map<string, number>();
  for (const s of shifts) dayHours.set(dayOfMs(s.start, tz), (dayHours.get(dayOfMs(s.start, tz)) ?? 0) + (s.end - s.start) / 3_600_000);
  const grid: { hours: number; money: number; ids: Set<number> }[][] = Array.from({ length: 7 }, () => BLOCKS.map(() => ({ hours: 0, money: 0, ids: new Set<number>() })));
  let used = 0;
  for (const s of shifts) {
    const d = dayOfMs(s.start, tz);
    const e = dayEarnings.get(d);
    const H = dayHours.get(d) ?? 0;
    if (e == null || e <= 0 || H <= 0) continue;
    used++;
    const rate = e / H;
    for (const c of chunks(s, tz)) {
      const b = blockIndex(c.hour);
      const cell = grid[c.dow][b];
      cell.hours += c.h;
      cell.money += rate * c.h;
      cell.ids.add(s.id);
    }
  }
  const cells: Cell[][] = grid.map((row) => row.map((c) => ({ hours: c.hours, money: c.money, shifts: c.ids.size, perHour: c.hours > 0 ? c.money / c.hours : null, enough: c.ids.size >= MIN_SHIFTS })));
  type Best = { dow: number; block: number; perHour: number; shifts: number };
  let best = null as Best | null;
  for (let dow = 0; dow < cells.length; dow++) {
    for (let block = 0; block < cells[dow].length; block++) {
      const c = cells[dow][block];
      if (c.enough && c.perHour != null && (best == null || c.perHour > best.perHour)) best = { dow, block, perHour: c.perHour, shifts: c.shifts };
    }
  }
  return { cells, best, used, total: shifts.length };
}

export type WageShift = { id: number; start: number; hours: number; gross: number; km: number; paidKm: number | null; left: number };

/**
 * The true hourly wage waterfall. Electricity is the existing cost per km, split into the paid km and the dead km (where the
 * paid km are known); wear is a per-km allowance on all shift km. Estimate.
 */
export function trueWage(shifts: ShiftIn[], dayEarnings: Map<string, number>, elecPerKm: number, wearPerKm: number, tz: string) {
  const dayHours = new Map<string, number>();
  for (const s of shifts) dayHours.set(dayOfMs(s.start, tz), (dayHours.get(dayOfMs(s.start, tz)) ?? 0) + (s.end - s.start) / 3_600_000);
  let gross = 0;
  let hours = 0;
  let kmPaid = 0;
  let kmDead = 0;
  let kmUnknown = 0;
  let missingPaid = 0;
  const per: WageShift[] = [];
  for (const s of shifts) {
    const h = (s.end - s.start) / 3_600_000;
    const d = dayOfMs(s.start, tz);
    const dayH = dayHours.get(d) ?? 0;
    const g = dayH > 0 ? ((dayEarnings.get(d) ?? 0) * h) / dayH : 0;
    hours += h;
    gross += g;
    if (s.paidKm == null) {
      kmUnknown += s.km;
      missingPaid++;
    } else {
      const paid = Math.min(s.paidKm, s.km);
      kmPaid += paid;
      kmDead += s.km - paid;
    }
    per.push({ id: s.id, start: s.start, hours: h, gross: g, km: s.km, paidKm: s.paidKm, left: g - s.km * (elecPerKm + wearPerKm) });
  }
  const elecPaid = (kmPaid + kmUnknown) * elecPerKm;
  const elecDead = kmDead * elecPerKm;
  const wear = (kmPaid + kmDead + kmUnknown) * wearPerKm;
  const left = gross - elecPaid - elecDead - wear;
  return { gross, hours, kmPaid, kmDead, kmUnknown, missingPaid, elecPaid, elecDead, wear, left, perHour: hours > 0 ? left / hours : null, per, shifts: shifts.length };
}

/** Average dollars per shift hour for shifts in each group (a shift is in the group its day belongs to). */
export function groupPay(shifts: ShiftIn[], dayEarnings: Map<string, number>, groupOfDay: (day: string) => string | null, tz: string) {
  const dayHours = new Map<string, number>();
  for (const s of shifts) dayHours.set(dayOfMs(s.start, tz), (dayHours.get(dayOfMs(s.start, tz)) ?? 0) + (s.end - s.start) / 3_600_000);
  const out = new Map<string, { hours: number; money: number; shifts: number }>();
  for (const s of shifts) {
    const d = dayOfMs(s.start, tz);
    const g = groupOfDay(d);
    const e = dayEarnings.get(d);
    const H = dayHours.get(d) ?? 0;
    if (!g || e == null || e <= 0 || H <= 0) continue;
    const h = (s.end - s.start) / 3_600_000;
    const cur = out.get(g) ?? { hours: 0, money: 0, shifts: 0 };
    cur.hours += h;
    cur.money += (e * h) / H;
    cur.shifts += 1;
    out.set(g, cur);
  }
  return out;
}

/** Generate the hours preview in UTC without storing example shifts. */
export function sampleEarn() {
  const H = 3_600_000;
  const day = 24 * H;
  const todayUtc = Math.floor(Date.now() / day) * day;
  const fridayOffset = (new Date(todayUtc).getUTCDay() + 2) % 7;
  const base = todayUtc - (fridayOffset + 56) * day;
  const shifts: ShiftIn[] = [];
  const dayEarnings = new Map<string, number>();
  for (let w = 0; w < 8; w++) {
    for (const [dayOffset, startHourUtc, hours, pay] of [[0, 18, 4, 120], [2, 12, 3, 45], [3, 17, 5, 80]] as const) {
      const start = base + (w * 7 + dayOffset) * 24 * H + startHourUtc * H;
      const id = shifts.length + 1;
      shifts.push({ id, start, end: start + hours * H, km: hours * 18, paidKm: Math.round(hours * 12) });
      const local = new Date(start).toISOString().slice(0, 10);
      dayEarnings.set(local, (dayEarnings.get(local) ?? 0) + pay);
    }
  }
  return { shifts, dayEarnings, since: new Date(base).toISOString().slice(0, 10) };
}
