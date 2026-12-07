import "server-only";

import { getAllDrives, localDay } from "./drive-data";
import { loanSchedule } from "@/lib/loan";
import { simulate } from "@/lib/planner";
import { validDay } from "@/lib/timeline";
import { getSoftwareHistory } from "./car-history";
import { read } from "./db";
import { getCharges, getSettings, sStr, today, TZ } from "./journal-data";
import { carId } from "./live";
import { getMoneyPage } from "./money";
import { shownMilestones, upcomingMilestones } from "./milestones";
import { diaryFor, type StoryLine } from "./story";

/**
 * The Story (work order 7, O1, first version): the car's life as chapters by season, gathered only from existing records (completed drives and shown milestones).
 * A quiet season is a short chapter. Nothing here is estimated: each figure is a sum, a maximum or a count over the drives the Drives page lists.
 */
export type Moment = { id: string; at: Date; title: string; detail: string; href?: string; driveId?: number; medal?: boolean };
export type StoryPhoto = { driveId: number; filename: string; day: string };
export type Chapter = {
  id: string;
  title: string;
  season: "winter" | "spring" | "summer" | "autumn";
  drives: number;
  km: number;
  hours: number;
  months: { label: string; km: number }[];
  moments: Moment[];
  photos: StoryPhoto[];
  diary: { day: string; lines: StoryLine[] } | null;
};

const SEASONS = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"] as const;
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const fmtDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });

export type SpineData = { points: { date: string; balance: number }[]; principal: number; todayIndex: number; paidPct: number | null; earned: { date: string; total: number }[]; projected: { date: string; balance: number; lump: number }[] };

export async function getStory(includePrivate: boolean) {
  const [drives, milestones, money, photos, settings, charges, software, next, [firstShift]] = await Promise.all([
    getAllDrives().catch(() => []), shownMilestones().catch(() => []), getMoneyPage().catch(() => null),
    includePrivate ? read<StoryPhoto>(`
      with album_dates as (
        select distinct on (d.id) d.id as "driveId", p.filename,
          coalesce(p.captured_at, d.start_date at time zone 'UTC') at time zone $2 as taken
        from journal.drive_photos p join drives d on d.id = p.drive_id
        where d.car_id = $1 and d.end_date is not null
          and p.mime in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')
        order by d.id, p.captured_at nulls last, p.id
      ), ranked as (
        select *, row_number() over (
          partition by date_trunc('quarter', taken - interval '2 months')
          order by taken, "driveId"
        ) as rank
        from album_dates
      )
      select "driveId", filename, taken::date::text as day
      from ranked where rank <= 3 order by taken, "driveId"`, [carId, TZ]).catch(() => []) : [],
    getSettings().catch(() => ({})), getCharges().catch(() => []), getSoftwareHistory().catch(() => []),
    upcomingMilestones().catch(() => []),
    read<{ start: Date }>("select started_at as start from journal.shifts where ended_at is not null order by started_at limit 1").catch(() => []),
  ]);
  let spine: SpineData | null = null;
  if (money) {
    const loan = money.home.goal.loan;
    const rows = loanSchedule(loan);
    if (rows.length > 1) {
      const points = [{ date: loan.firstPayment, balance: loan.principal }, ...rows.map((r) => ({ date: r.date, balance: r.balance }))];
      const todayIndex = Math.max(0, points.filter((p) => p.date <= money.home.asOf).length - 1);
      // The earned-back line: month by month, the Uber payoff share plus the estimated gas saved, as the Money page counts them, added up.
      const split = money.home.contributions.split;
      const compareRav4 = money.home.basis.compare === "rav4";
      let running = 0;
      const earned = [...money.months].sort((a, b) => a.month.localeCompare(b.month)).map((m) => {
        running += m.uber * split + (compareRav4 ? m.savedRav4 : m.savedCivic);
        return { date: `${m.month}-28`, total: running };
      });
      const projected: SpineData["projected"] = [];
      if (money.planner.withPlan.ok) simulate(money.planner, ({ date, balance, lump }) => { projected.push({ date, balance, lump }); });
      spine = { points, principal: loan.principal, todayIndex, paidPct: money.home.goal.pct, earned, projected };
    }
  }
  const sorted = [...drives].sort((a, b) => a.start.getTime() - b.start.getTime());
  const seasonForDay = (day: string) => {
    const y = Number(day.slice(0, 4));
    const m = Number(day.slice(5, 7)) - 1;
    const season = SEASONS[m];
    // December belongs to the winter that ends the next year.
    const sy = m === 11 ? y + 1 : y;
    return { key: `${sy}-${season}`, season, year: sy };
  };
  const keyOf = (d: Date) => seasonForDay(localDay(d));
  const photosBySeason = Map.groupBy(photos, ({ day }) => seasonForDay(day).key);
  const byKey = Map.groupBy(sorted, (drive) => keyOf(drive.start).key);
  const first = sorted[0];
  const delivery = sStr(settings, "delivery_date", "");
  const firstCharge = charges[0];
  const history: Moment[] = [
    ...milestones.map((m) => ({ id: m.key, at: m.shown_at, title: m.label, detail: m.detail ?? "", href: "/money/milestones", medal: true })),
    ...software.map((m) => ({ id: `software-${m.version}-${m.installed.toISOString()}`, at: m.installed, title: "Software update", detail: m.version, href: "/car/software" })),
  ];
  if (validDay(delivery) && delivery <= today()) history.push({ id: "delivery", at: new Date(`${delivery}T12:00:00Z`), title: "Delivery day", detail: "" });
  if (first) history.push({ id: "first-drive", at: first.start, title: "First recorded drive", detail: `${first.km.toFixed(1)} km`, href: `/drives/${first.id}`, driveId: first.id });
  if (firstCharge) history.push({ id: "first-charge", at: firstCharge.start, title: "First recorded charge", detail: `${firstCharge.added.toFixed(1)} kWh added`, href: `/charging/${firstCharge.id}` });
  if (firstShift) history.push({ id: "first-shift", at: firstShift.start, title: "First completed Uber shift", detail: "", href: "/trips/shift" });
  const historyBySeason = Map.groupBy(history, ({ at }) => keyOf(at).key);
  const anchor = [...sorted.map((drive) => localDay(drive.start)), ...history.map(({ at }) => localDay(at)), ...photos.map(({ day }) => day)].sort()[0];
  const seasons = new Map<string, ReturnType<typeof seasonForDay>>();
  if (anchor) {
    const end = today().slice(0, 7);
    const month = new Date(`${anchor.slice(0, 7)}-01T12:00:00Z`);
    for (let day = month.toISOString().slice(0, 10); day.slice(0, 7) <= end; day = month.toISOString().slice(0, 10)) {
      const season = seasonForDay(day);
      seasons.set(season.key, season);
      month.setUTCMonth(month.getUTCMonth() + 1);
    }
  }
  const chapters: Chapter[] = await Promise.all([...seasons].map(async ([id, { season, year }]) => {
    const list = byKey.get(id) ?? [];
    const monthKm = new Map<string, number>();
    for (const d of list) {
      const day = localDay(d.start);
      const label = `${MONTH[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
      monthKm.set(label, (monthKm.get(label) ?? 0) + d.km);
    }
    const moments = [...(historyBySeason.get(id) ?? [])];
    const longest = [...list].sort((a, b) => b.km - a.km)[0];
    if (longest && list.length > 1) moments.push({ id: "longest", at: longest.start, title: "The longest drive", detail: `${longest.km.toFixed(1)} km`, href: `/drives/${longest.id}`, driveId: longest.id });
    const cold = list.filter((d) => d.temp != null).sort((a, b) => (a.temp as number) - (b.temp as number))[0];
    if (cold && cold.temp != null) moments.push({ id: "coldest", at: cold.start, title: "The coldest drive", detail: `${Math.round(cold.temp)} °C`.replace("-", "−"), href: `/drives/${cold.id}`, driveId: cold.id });
    const eff = list.filter((d) => d.whKm != null && d.km >= 5).sort((a, b) => (a.whKm as number) - (b.whKm as number))[0];
    if (eff && eff.whKm != null) moments.push({ id: "efficient", at: eff.start, title: "The most efficient drive (5 km or more)", detail: `${Math.round(eff.whKm)} Wh/km`, href: `/drives/${eff.id}`, driveId: eff.id });
    const lastDrive = list.at(-1);
    const quoteDay = lastDrive && localDay(lastDrive.start);
    const lines = includePrivate && quoteDay ? await diaryFor(quoteDay).catch(() => null) : null;
    return {
      id,
      title: `${cap(season)} ${year}`,
      season,
      drives: list.length,
      km: list.reduce((s, d) => s + d.km, 0),
      hours: list.reduce((s, d) => s + d.minutes, 0) / 60,
      months: [...monthKm].map(([label, km]) => ({ label, km })),
      moments: moments.sort((a, b) => +a.at - +b.at),
      photos: photosBySeason.get(id) ?? [],
      diary: quoteDay && lines?.length ? { day: quoteDay, lines } : null,
    };
  }));
  return { chapters, first: anchor ? fmtDay(new Date(`${anchor}T12:00:00Z`)) : null, totalKm: sorted.reduce((s, d) => s + d.km, 0), totalDrives: sorted.length, spine, next: next.slice(0, 3) };
}
