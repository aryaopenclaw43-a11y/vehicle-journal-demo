// Guardian: quiet detectors that compare the car with its own history. Pure functions, no database, so a small
// script can feed each one a made-up series. Every detector needs a minimum amount of data and returns null
// (never a guess) when it does not have it.

export type Kind = "tires" | "drain" | "efficiency" | "charging" | "silence" | "weather";
export type Sure = "low" | "medium" | "high";
export type Notice = {
  id: string;
  kind: Kind;
  level: "warn" | "info";
  title: string;
  detail: string;
  sure: Sure;
  /** What the notice is based on, shown with it. */
  basis: string;
  /** Four small lines for the tire notice. */
  chart?: { name: string; points: number[] }[];
  /** YYYY-MM-DD the condition was seen. */
  day: string;
  href?: string;
};

export const KINDS: { kind: Kind; label: string; help: string }[] = [
  { kind: "tires", label: "Slow tire leak", help: "One tire sinking against the other three." },
  { kind: "drain", label: "Overnight drain", help: "More battery lost while parked than usual for that temperature." },
  { kind: "efficiency", label: "Efficiency drift", help: "Recent Wh/km above your own norm for the same temperatures." },
  { kind: "charging", label: "Slow home charging", help: "Home charging slower than your usual." },
  { kind: "silence", label: "A long silence", help: "The dashboard stopped recording for many hours." },
  { kind: "weather", label: "First frost and deep cold", help: "Once a season, from the forecast." },
];

const BAR_TO_PSI = 14.5038;
const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const bandOf = (t: number) => Math.floor(t / 5) * 5;
const DAY = 86_400_000;
export const dayOf = (ms: number, tz = "UTC") => new Date(ms).toLocaleDateString("en-CA", { timeZone: tz });

/** Least squares line through (x, y): slope, intercept and r squared. */
export function fit(xs: number[], ys: number[]) {
  const n = xs.length;
  if (n < 3) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
    syy += (ys[i] - my) ** 2;
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx, r2: syy === 0 ? 0 : (sxy * sxy) / (sxx * syy) };
}

// ---------- 1. slow tire leak ----------

export type TireDay = { day: string; fl: number; fr: number; rl: number; rr: number };
const TIRE_NAMES = { fl: "Front left", fr: "Front right", rl: "Rear left", rr: "Rear right" } as const;

/**
 * Daily median pressure per tire (bar). Each tire is compared with the mean of the other three on the same day, so
 * cold weather, which lowers all four, does not trigger it. Needs 6 days in the last 14 and a clear downward line.
 */
export function tireLeak(days: TireDay[], now = Date.now()): Notice | null {
  const recent = days.filter((d) => now - Date.parse(`${d.day}T12:00:00Z`) <= 14 * DAY).sort((a, b) => a.day.localeCompare(b.day));
  if (recent.length < 6) return null;
  const x = recent.map((d) => (Date.parse(`${d.day}T12:00:00Z`) - Date.parse(`${recent[0].day}T12:00:00Z`)) / DAY);
  let worst: { k: keyof typeof TIRE_NAMES; drop: number; slope: number; r2: number; now: number } | null = null;
  for (const k of Object.keys(TIRE_NAMES) as (keyof typeof TIRE_NAMES)[]) {
    const others = (Object.keys(TIRE_NAMES) as (keyof typeof TIRE_NAMES)[]).filter((o) => o !== k);
    const dev = recent.map((d) => d[k] - others.reduce((s, o) => s + d[o], 0) / 3);
    const f = fit(x, dev);
    if (!f) continue;
    const span = x[x.length - 1] - x[0];
    const drop = -f.slope * span;
    const nowDev = f.intercept + f.slope * x[x.length - 1];
    if (f.slope <= -0.012 && drop >= 0.08 && f.r2 >= 0.5 && nowDev <= -0.05 && (!worst || drop > worst.drop)) worst = { k, drop, slope: f.slope, r2: f.r2, now: nowDev };
  }
  if (!worst) return null;
  const psi = (b: number) => (b * BAR_TO_PSI).toFixed(1);
  const last = recent[recent.length - 1];
  return {
    id: `tires-${worst.k}-${last.day.slice(0, 7)}`,
    kind: "tires",
    level: "warn",
    title: `${TIRE_NAMES[worst.k]} tire may be leaking slowly`,
    detail: `Against the other three tires it has sunk about ${psi(worst.drop)} psi over ${recent.length} days (${psi(-worst.slope)} psi a day). Check it with a gauge when the tires are cold; a nail or a leaking valve is the usual cause.`,
    sure: worst.r2 >= 0.8 ? "high" : "medium",
    basis: `Daily median pressure of each tire over ${recent.length} days, compared tire against tire so the cold does not count. Line fit r² ${worst.r2.toFixed(2)}.`,
    chart: (Object.keys(TIRE_NAMES) as (keyof typeof TIRE_NAMES)[]).map((k) => ({ name: TIRE_NAMES[k], points: recent.map((d) => Math.round(d[k] * BAR_TO_PSI * 10) / 10) })),
    day: last.day,
  };
}

// ---------- 2. overnight drain ----------

export type Night = { day: string; loss: number; hours: number; temp: number; kind: "unplugged" | "plugged" | "charged" };

/** The latest unplugged night in the last 3 days against the usual for that 5 degree band. Needs 5 earlier nights in the band. */
export function overnightDrain(nights: Night[], now = Date.now()): Notice | null {
  const unplugged = nights.filter((n) => n.kind === "unplugged" && n.hours > 0).sort((a, b) => a.day.localeCompare(b.day));
  const latest = [...unplugged].reverse().find((n) => now - Date.parse(`${n.day}T12:00:00Z`) <= 3 * DAY);
  if (!latest) return null;
  const same = unplugged.filter((n) => n !== latest && n.day < latest.day && bandOf(n.temp) === bandOf(latest.temp));
  if (same.length < 5) return null;
  const rate = median(same.map((n) => n.loss / n.hours));
  if (rate == null) return null;
  const expected = Math.max(0.5, rate * latest.hours);
  if (!(latest.loss - expected >= 3 && latest.loss >= 1.8 * expected)) return null;
  const b = bandOf(latest.temp);
  return {
    id: `drain-${latest.day}`,
    kind: "drain",
    level: "info",
    title: `More battery lost overnight than usual`,
    detail: `The night of ${latest.day} the battery fell ${latest.loss.toFixed(0)} points over ${latest.hours.toFixed(0)} hours. Your usual for ${b} to ${b + 5} °C would be about ${expected.toFixed(1)}. Sentry mode, an app waking the car or a long preconditioning can do this.`,
    sure: same.length >= 10 ? "high" : "medium",
    basis: `${same.length} earlier unplugged nights between ${b} and ${b + 5} °C, scaled by hours parked. Temperatures are the hourly Demo region average.`,
    day: latest.day,
  };
}

// ---------- 3. efficiency drift ----------

export type DriveWh = { t: number; km: number; wh: number; temp: number };

/** Last two weeks against the owner's own median per 5 degree band. Needs 5 recent drives and 5 earlier ones in each band used. */
export function efficiencyDrift(drives: DriveWh[], now = Date.now()): Notice | null {
  const cut = now - 14 * DAY;
  const older = drives.filter((d) => d.t < cut);
  const recent = drives.filter((d) => d.t >= cut && d.km >= 3);
  if (recent.length < 5) return null;
  const base = new Map<number, number>();
  for (const b of new Set(older.map((d) => bandOf(d.temp)))) {
    const list = older.filter((d) => bandOf(d.temp) === b).map((d) => d.wh);
    if (list.length >= 5) base.set(b, median(list)!);
  }
  const used = recent.filter((d) => base.has(bandOf(d.temp)));
  if (used.length < 5) return null;
  const km = used.reduce((s, d) => s + d.km, 0);
  const ratio = used.reduce((s, d) => s + (d.wh / base.get(bandOf(d.temp))!) * d.km, 0) / km;
  if (ratio < 1.12) return null;
  const pct = Math.round((ratio - 1) * 100);
  const day = dayOf(now);
  return {
    id: `efficiency-${day.slice(0, 7)}-${ratio >= 1.2 ? "high" : "mid"}`,
    kind: "efficiency",
    level: ratio >= 1.2 ? "warn" : "info",
    title: `Using ${pct}% more energy than your norm`,
    detail: `Over the last two weeks the car used about ${pct}% more Wh/km than in earlier drives at the same temperatures. Tire pressure, a roof rack, heavier loads, more highway or a new software version can all do this.`,
    sure: used.length >= 12 ? "high" : "medium",
    basis: `${used.length} drives of 3 km or more in the last 14 days (${Math.round(km)} km), each against your own median for its 5 degree band, from ${older.length} earlier drives. Rated-range drop converted with the car's efficiency.`,
    day,
  };
}

// ---------- 4. slower home charging ----------

export type HomeCharge = { t: number; kw: number; kind: string; added: number; minutes: number };

/** The latest home session in the last 14 days against the median of earlier ones of the same kind. Needs 5 earlier sessions. */
export function slowHomeCharging(sessions: HomeCharge[], now = Date.now()): Notice | null {
  const ok = sessions.filter((s) => s.added >= 3 && s.minutes >= 20 && s.kw > 0).sort((a, b) => a.t - b.t);
  const latest = ok[ok.length - 1];
  if (!latest || now - latest.t > 14 * DAY) return null;
  const before = ok.filter((s) => s !== latest && s.kind === latest.kind);
  if (before.length < 5) return null;
  const usual = median(before.map((s) => s.kw))!;
  if (!(latest.kw < 0.8 * usual && usual - latest.kw >= 0.5)) return null;
  const day = dayOf(latest.t);
  return {
    id: `charging-${day}`,
    kind: "charging",
    level: "info",
    title: "Home charging was slower than usual",
    detail: `The session on ${day} peaked at ${latest.kw.toFixed(1)} kW. Your ${before.length} earlier ${latest.kind} sessions at home had a median of ${usual.toFixed(1)} kW. A warm charger cable, a shared circuit, a lower amp setting or a very cold battery can do this.`,
    sure: before.length >= 10 ? "high" : "medium",
    basis: `Peak charger power of ${before.length} earlier home sessions of the same kind (${latest.kind}), each at least 20 minutes and 3 kWh.`,
    day,
  };
}

// ---------- 5. a long silence ----------

/** A gap of 6 hours or more between the dashboard's own 15 minute records in the last 2 days. Needs 96 records. */
export function longSilence(times: number[], now = Date.now(), total = times.length): Notice | null {
  if (total < 96) return null;
  const t = [...times].sort((a, b) => a - b);
  let gap: { from: number; to: number } | null = null;
  for (let i = 1; i < t.length; i++) {
    if (t[i] < now - 2 * DAY) continue;
    if (t[i] - t[i - 1] >= 6 * 3_600_000 && (!gap || t[i] - t[i - 1] > gap.to - gap.from)) gap = { from: t[i - 1], to: t[i] };
  }
  if (!gap) return null;
  const hours = Math.round((gap.to - gap.from) / 3_600_000);
  const day = dayOf(gap.from);
  return {
    id: `silence-${gap.from}`,
    kind: "silence",
    level: "info",
    title: `The dashboard recorded nothing for ${hours} hours`,
    detail: `Nothing was saved between ${new Date(gap.from).toLocaleString("en-CA", { timeZone: "UTC", weekday: "short", hour: "numeric", minute: "2-digit" })} and ${new Date(gap.to).toLocaleString("en-CA", { timeZone: "UTC", weekday: "short", hour: "numeric", minute: "2-digit" })}. That points to the PC being off or asleep, or Docker being stopped, not to the car.`,
    sure: "high",
    basis: `The Journal saves a snapshot every 15 minutes; ${total} snapshots exist and this stretch has none.`,
    day,
    href: "/settings/health",
  };
}

// ---------- 6. first frost and deep cold ----------

/** Season label: July to June, so a winter belongs to one year pair. */
export const seasonOf = (day: string) => {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7));
  const a = m >= 7 ? y : y - 1;
  return `${a}-${String(a + 1).slice(2)}`;
};

/** From the next 48 hours of forecast: the first frost of the season (0 °C or below) and deep cold (-20 °C or below), once each. */
export function weatherNotes(forecastMin48h: number | null, hours: number, day: string): Notice[] {
  if (forecastMin48h == null || hours < 24) return [];
  const season = seasonOf(day);
  const out: Notice[] = [];
  const m = day.slice(5, 7);
  const winterSeason = ["09", "10", "11", "12", "01", "02", "03", "04", "05"].includes(m);
  if (forecastMin48h <= 0 && winterSeason) {
    out.push({
      id: `frost-${season}`,
      kind: "weather",
      level: "info",
      title: "First frost is in the forecast",
      detail: `The forecast low in the next two days is ${forecastMin48h.toFixed(0)} °C. Tires lose about 1 psi for every 6 °C, and range drops in the cold. Check tire pressure and consider plugging in overnight.`,
      sure: "medium",
      basis: `The hourly Demo region forecast already saved by the Journal for the next 48 hours (${hours} hours available). It is a forecast, not a reading.`,
      day,
    });
  }
  if (forecastMin48h <= -20) {
    out.push({
      id: `deepcold-${season}`,
      kind: "weather",
      level: "warn",
      title: "Deep cold is in the forecast",
      detail: `The forecast low in the next two days is ${forecastMin48h.toFixed(0)} °C. Expect noticeably less range, slower charging and a longer warm-up. Plug in when parked and precondition while plugged in.`,
      sure: "medium",
      basis: `The hourly Demo region forecast already saved by the Journal for the next 48 hours (${hours} hours available).`,
      day,
    });
  }
  return out;
}
