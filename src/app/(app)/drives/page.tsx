import { KeyNumbers } from "@/components/key-numbers";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";

import { ColumnChart } from "@/components/charts/column-chart";
import { Award, CalendarDays, Flame, GitCompareArrows, MapPin } from "lucide-react";

import { InfoButton, List, Row, SplitBar, Stat } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { PageHeader } from "@/components/page-header";
import { RouteSegments } from "@/components/route-segments";
import { km } from "@/lib/format";
import { gapDays, getDataGaps } from "@/server/data-gaps";
import { getAllDrives, getRangeSpeeds } from "@/server/drive-data";
import { fitWeatherEfficiency, weatherIndex } from "@/lib/weather-efficiency";
import { getDrives, getLatestCompletedDrive, resolvePeriod } from "@/server/drives";
import { figure } from "@/server/prepared";
import { YearRing } from "@/components/year-ring";
import { awayDays } from "@/server/away";
import { today } from "@/server/journal-data";
import { offsetDay } from "@/lib/timeline";
import { firstPositionDay } from "@/server/eras";
import { getRouteMarks } from "@/server/route-library";

import { DRIVES_SEGMENTS } from "./_segments";
import { type DriveView, DriveExplorer } from "./_components/drive-explorer";
import { DriveFilters } from "./_components/filters";
import { PeriodPicker } from "./_components/period-picker";
import { control, Journeys } from "./routes/parts";
import { flagsForSlots, slotRange } from "@/lib/bookmark-flags";
import { getBookmarkNotes } from "@/server/bookmark-flags";
import { TagSuggestions } from "./tag-suggestions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Drives" };

const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { day: "numeric", month: "short", timeZone: "UTC" });

type SP = { replay?: string; p?: string; from?: string; to?: string; tag?: string; place?: string; kmMin?: string; kmMax?: string; tMin?: string; tMax?: string; journeys?: string };

export default async function DrivesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  if (sp.replay === "1") {
    const last = await getLatestCompletedDrive().catch(() => null);
    if (last) redirect(`/drives/${last.id}?play=1#replay`);
    redirect("/drives");
  }
  const r = resolvePeriod(sp.p, sp.from, sp.to);
  const jar = await cookies();
  const ghost = jar.get("journal-ghost-period")?.value === "on" && jar.get("demo")?.value !== "1";
  const [d, speeds, gaps] = await Promise.all([getDrives(r.from, r.to), getRangeSpeeds(r.from, r.to).catch(() => null), getDataGaps(400).catch(() => [])]);
  const gapSet = gapDays(gaps);
  const ringYear = Number(today().slice(0, 4));
  const ring = await figure("year-ring").catch(() => null);
  const away = await awayDays().catch(() => new Set<string>());

  // Item 34: filters from the address. They narrow the list; the totals and the chart above still show the whole period.
  const f = (v?: string) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
  const [kmMin, kmMax, tMin, tMax] = [f(sp.kmMin), f(sp.kmMax), f(sp.tMin), f(sp.tMax)];
  const place = sp.place?.trim().toLowerCase();
  const shown = d.drives.filter(
    (x) =>
      (!sp.tag || (sp.tag === "none" ? x.tag == null : x.tag === sp.tag)) &&
      (!place || `${x.from ?? ""} ${x.to ?? ""}`.toLowerCase().includes(place)) &&
      (kmMin == null || x.km >= kmMin) &&
      (kmMax == null || x.km <= kmMax) &&
      (tMin == null || (x.temp != null && x.temp >= tMin)) &&
      (tMax == null || (x.temp != null && x.temp <= tMax)),
  );
  const journeyView = sp.journeys === "1";
  const journeyCookie = journeyView ? jar : null;
  const gap = Number(journeyCookie?.get("journey-gap")?.value);
  const toggle = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) if (key !== "journeys" && typeof value === "string") toggle.set(key, value);
  if (!journeyView) toggle.set("journeys", "1");

  // Long ranges read better as weekly bars.
  const weekly = d.days.length > 45;
  const bars = weekly
    ? Array.from({ length: Math.ceil(d.days.length / 7) }, (_, i) => {
        const chunk = d.days.slice(i * 7, i * 7 + 7);
        return { day: chunk[0].day, km: chunk.reduce((s, x) => s + x.km, 0), gap: chunk.some((x) => gapSet.has(x.day)) };
      })
    : d.days.map((x) => ({ ...x, gap: gapSet.has(x.day) }));
  // Time bookmarks that fall in a bar become a flag on it (A2 item 11).
  const barSlots = bars.map((b, i) => ({ day: b.day, span: weekly ? Math.min(7, d.days.length - i * 7) : 1 }));
  const barRange = jar.get("demo")?.value === "1" ? null : slotRange(barSlots);
  const barNotes = barRange ? await getBookmarkNotes(barRange.from, barRange.to).catch(() => new Map<string, string[]>()) : new Map<string, string[]>();
  const barFlags = flagsForSlots(barSlots, barNotes);
  const avgBar = bars.length ? bars.reduce((s, b) => s + b.km, 0) / bars.length : 0;
  const prior = new Map<string, number>();
  if (ghost && d.days.length > 1) {
    const from = offsetDay(r.from, -d.days.length);
    const to = offsetDay(r.from, -1);
    const first = await firstPositionDay().catch(() => null);
    if (first && first <= to) {
      const earlier = await getDrives(from < first ? first : from, to).catch(() => null);
      for (const day of earlier?.days ?? []) if (!gapSet.has(day.day)) prior.set(day.day, day.km);
    }
  }
  const previous = (day: string, index: number) => {
    const start = offsetDay(day, -d.days.length);
    const length = weekly ? Math.min(7, d.days.length - index * 7) : 1;
    const values = Array.from({ length }, (_, i) => prior.get(offsetDay(start, i)));
    return values.every((value) => value != null) ? values.reduce<number>((sum, value) => sum + (value ?? 0), 0) : null;
  };

  const marks = jar.get("demo")?.value !== "1" && !journeyView
    ? await getRouteMarks(shown.map(({ id }) => id)).catch(() => undefined)
    : undefined;
  // Fair comparison (item 92): the period's drives against the owner's own temperature curve, weighted by distance. 100 is normal for the weather.
  const fairFit = fitWeatherEfficiency(await getAllDrives().catch(() => []));
  const fairScores = fairFit ? d.drives.flatMap((x) => { const v = weatherIndex(fairFit, x); return v == null ? [] : [{ v, km: x.km }]; }) : [];
  const fairKm = fairScores.reduce((s, r) => s + r.km, 0);
  const fair = fairKm > 0 ? fairScores.reduce((s, r) => s + r.v * r.km, 0) / fairKm : null;
  const views: DriveView[] = shown.map((x) => ({
    id: x.id,
    when: x.start.toLocaleString("en-CA", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "UTC" }),
    day: x.start.toLocaleDateString("en-CA", { timeZone: "UTC" }),
    dayLabel: x.start.toLocaleDateString("en-CA", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" }),
    time: x.start.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }),
    km: x.km,
    minutes: x.minutes,
    from: x.from,
    to: x.to,
    whKm: x.whKm,
    temp: x.temp,
    speedMax: x.speedMax,
    powerMax: x.powerMax,
    tag: x.tag,
    mark: marks?.get(x.id),
  }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Drives"
        sub={r.from === r.to ? dayLabel(r.from) : `${dayLabel(r.from)} to ${dayLabel(r.to)}`}
        actions={<div className="flex flex-wrap justify-end gap-2">
          <Link href="/print" className="inline-flex min-h-11 items-center rounded-full border px-3 text-sm">Print Shop</Link>
          <PeriodPicker period={r.period} from={r.from} to={r.to} base="/drives" custom={r.period === "custom"} />
        </div>}
      />
      <RouteSegments label="Drives view" items={DRIVES_SEGMENTS} />
      <KeyNumbers set="drives" />
      <TagSuggestions />

      {shown[0] && <div className="rounded-2xl border bg-surface-1 p-5">
        <h2 className="t-title-2">Latest drive in this period</h2>
        <p className="mt-1 text-text-2">{km(shown[0].km)} km</p>
        <Link className={control} href={`/drives/${shown[0].id}?play=1#replay`}>Play drive</Link>
      </div>}
      <div className="flex flex-wrap items-center gap-3">
        <DriveFilters />
      </div>

      <div className="grid gap-2">
        <div className="flex flex-wrap gap-2">
          <Link className={control} href="/drives/routes">Usual routes</Link>
          <Link className={control} href="/drives/firsts">Firsts and records</Link>
          <Link className={control} href="/drives/streets">Your streets</Link>
          <Link className={control} href={`/drives?${toggle}`}>
            {journeyView ? "Show individual drives" : "Group into journeys"}
          </Link>
        </div>
        {!journeyView ? <DriveExplorer drives={views} total={d.drives.length} /> : journeyCookie?.get("demo")?.value === "1" ? <p>Journeys are hidden in Demo.</p> : <Journeys drives={d.drives} matches={new Set(shown.map((x) => x.id))} gap={Number.isInteger(gap) && gap >= 1 && gap <= 120 ? gap : 15} />}
      </div>

      <dl className="grid grid-cols-3 gap-2 rounded-[20px] border bg-surface-1 p-4 md:hidden">
        {[
          ["Distance", km(d.totalKm), "km"],
          ["Drives", String(d.drives.length), ""],
          ["Avg energy", d.avgWh == null ? "–" : String(Math.round(d.avgWh)), "Wh/km"],
          ...(fair == null ? [] : [["Fair index", String(Math.round(fair)), ""]]),
        ].map(([k, v, u]) => (
          <div key={k} className="min-w-0">
            <dt className="t-footnote text-text-2">{k}</dt>
            <dd className="t-title-2 tabular-nums">
              {v}
              {u && <span className="t-footnote ml-1 text-text-2">{u}</span>}
            </dd>
          </div>
        ))}
      </dl>
      <div className="grid grid-cols-2 gap-3 max-md:hidden md:gap-4 lg:grid-cols-3">
        <Stat label="Distance" value={km(d.totalKm)} unit="km" className="col-span-2 lg:col-span-1" />
        <Stat label="Drives" value={String(d.drives.length)} />
        <Stat
          label="Average energy"
          value={d.avgWh == null ? "–" : String(Math.round(d.avgWh))}
          unit="Wh/km"
          note={fair == null ? undefined : `Fair index ${Math.round(fair)} (100 is normal for the weather)`}
          info={
            <InfoButton title="Average energy">
              <p>Measured from the battery, so it is a little lower than what the wall charger delivers.</p>
              <p>The fair index divides each drive by what your own temperature curve expects, so months can be compared honestly: below 100 is better than the weather predicts.</p>
            </InfoButton>
          }
        />
      </div>

      {bars.length > 1 && (
        <Card title={`Km per ${weekly ? "week" : "day"}`} subtitle={`Driving on ${d.drivingDays} days${weekly ? ", weekly totals" : ""}`}>
          <ColumnChart
            label={`Km per ${weekly ? "week" : "day"}`}
            unit="km"
            categories={bars.map((b, i) => ({ label: dayLabel(b.day), flag: barFlags[i], values: [Math.round(b.km * 10) / 10], gap: b.gap, previous: ghost ? previous(b.day, i) : undefined }))}
            ghostLabel={ghost ? "Previous equivalent period" : undefined}
            series={[{ name: "Distance", color: "var(--info)" }]}
            average={Math.round(avgBar * 10) / 10}
            decimals={1}
          />
        </Card>
      )}

      {ring && (
        <Card title={`${ringYear}, a tick a day`} subtitle="Tap a day to see it, again to open it in the Time Machine">
          <YearRing days={ring.map((d) => ({ ...d, away: away.has(d.day) }))} year={ringYear} />
        </Card>
      )}

      {speeds && speeds.totalSec > 0 && (
        <Card
          title="Speed"
          subtitle="Share of driving time in this period"
          info={
            <InfoButton title="Speed breakdown">
              <p>Share of the time spent stopped, under 50 km/h, 50 to 90 km/h and over 90 km/h in this period, from TeslaMate's saved positions.</p>
            </InfoButton>
          }
        >
          <SplitBar
            parts={[
              { label: `Stopped ${Math.round((speeds.stopped / speeds.totalSec) * 100)}%`, value: speeds.stopped, tone: "muted" },
              { label: `Under 50 ${Math.round((speeds.under50 / speeds.totalSec) * 100)}%`, value: speeds.under50, tone: "info" },
              { label: `50 to 90 ${Math.round((speeds.mid / speeds.totalSec) * 100)}%`, value: speeds.mid, tone: "accent" },
              { label: `Over 90 ${Math.round((speeds.over90 / speeds.totalSec) * 100)}%`, value: speeds.over90, tone: "warn" },
            ]}
          />
        </Card>
      )}

      <List heading="More about your drives">
        <Row icon={MapPin} tone="info" label="Places visited" href="/drives/places" />
        <Row icon={Award} tone="accent" label="Records" href="/drives/records" />
        <Row icon={CalendarDays} tone="family" label="Weekly pattern" href="/drives/patterns" />
        <Row icon={Flame} tone="warn" label="Heat map" href="/drives/map" />
        <Row icon={GitCompareArrows} tone="muted" label="Compare two drives" href="/drives/compare" />
      </List>
    </div>
  );
}
