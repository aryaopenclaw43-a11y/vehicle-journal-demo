import Link from "next/link";
import { cookies } from "next/headers";
import { PageHeader } from "@/components/page-header";
import { InfoButton } from "@/components/kit";
import { getSettings, today } from "@/server/journal-data";
import { pickTiles } from "@/server/map-tiles";
import { newCellWeeks, streetCells, type StreetMode } from "@/server/streets";
import { StreetsMap } from "./map";

const modes: [StreetMode, string][] = [["traffic", "Traffic"], ["energy", "Energy"], ["stops", "Stops"], ["explored", "Explored"]];
const control = "inline-flex min-h-11 items-center rounded-xl border px-3 text-champagne";
const field = "min-h-11 max-w-full rounded-xl border bg-surface-1 px-2";

function bounded(value: string | undefined, min: number, max: number) {
  const n = value ? Number(value) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export default async function StreetsPage({ searchParams }: { searchParams: Promise<{ mode?: string; hour?: string; weekday?: string; temp?: string; drive?: string }> }) {
  const [q, jar, settings] = await Promise.all([searchParams, cookies(), getSettings()]);
  const drive = bounded(q.drive, 1, 2147483647);
  const mode = drive ? "energy" : modes.find(([key]) => key === q.mode)?.[0] ?? "traffic";
  const hour = bounded(q.hour, 0, 23);
  const weekday = bounded(q.weekday, 1, 7);
  const temperature = bounded(q.temp, -40, 10);
  const demo = jar.get("demo")?.value === "1";
  const readings = demo ? null : await streetCells(mode, hour, weekday, temperature, drive ?? undefined).catch(() => null);
  const weekly = mode === "explored" && !demo ? await newCellWeeks().catch(() => null) : null;
  return <div className="grid gap-4">
    <PageHeader title={drive ? "Costly moments" : "Your streets"} info={<InfoButton title="Recorded street cells">
      <p>Each point is a local 40 m cell. Speed is the time-weighted mean of saved samples. The hour and weekday are taken from the start of the drive.</p>
      <p>Energy per km estimates integrate recorded power and speed across sample intervals of up to 30 seconds. Stops count sampled time at zero speed within a drive.</p>
      <p>The city views require three completed drives per cell, except Explored, which shows any visited cell. The map displays at most 1,400 cells.</p>
    </InfoButton>} />
    <nav aria-label="Street views" className="flex flex-wrap gap-2">
      {modes.map(([key, label]) => <Link key={key} href={`/drives/streets?mode=${key}`} aria-current={!drive && mode === key ? "page" : undefined} className={control}>{label}</Link>)}
      <Link href="/drives/streets/art" className={control}>Map as art</Link>
    </nav>
    {!demo && !drive && <form action="/drives/streets" className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="mode" value={mode} />
      <label className="grid gap-1">Start hour<select name="hour" defaultValue={hour ?? ""} className={field}>
        <option value="">All hours</option>{Array.from({ length: 24 }, (_, h) => <option value={h} key={h}>{String(h).padStart(2, "0")}:00</option>)}
      </select></label>
      <label className="grid gap-1">Weekday<select name="weekday" defaultValue={weekday ?? ""} className={field}>
        <option value="">All days</option>{["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map((d, i) => <option key={d} value={i+1}>{d}</option>)}
      </select></label>
      {mode === "energy" && <label className="grid gap-1">Drive temperature<select name="temp" defaultValue={temperature ?? ""} className={field}>
        <option value="">All temperatures</option>{[-25,-15,-5,0,10].map((t) => <option key={t} value={t}>Below {t} °C</option>)}
      </select></label>}
      <button type="submit" className={control}>Apply</button>
    </form>}
    {demo ? <p>Street readings are hidden in Demo.</p> : !readings ? <p>The local street data is unavailable.</p> : <>
      {mode === "explored" && <p className="text-sm text-text-2">Gold identifies cells first recorded this month. A share of Demo region’s streets needs a complete local road inventory.</p>}
      {weekly && weekly.weeks.length > 0 && <section aria-label="New street cells by week" className="rounded-xl border p-3" data-private>
        <h2 className="t-headline">New street cells by week</h2>
        <p className="text-sm text-text-2">Cells (40 m squares) first driven through in each of the last eight weeks, Monday to Sunday. {weekly.total.toLocaleString("en-CA")} cells recorded in all. A cell is part of a street, not a named street.</p>
        <ul className="mt-2 grid gap-1 text-sm">{weekly.weeks.map((w) => <li key={w.week} className="flex justify-between gap-3"><span>Week of {w.week}</span><span className="tabular-nums">{w.cells.toLocaleString("en-CA")} new</span></li>)}</ul>
      </section>}
      {drive && <p className="text-sm text-text-2">The three highest sampled energy-per-km cells. Position and power samples alone cannot establish what caused each reading.</p>}
      <StreetsMap key={`${mode}:${hour}:${weekday}:${temperature}:${drive}`} cells={readings.cells} mode={mode} month={today().slice(0, 7)}
        theme={jar.get("theme")?.value === "light" ? "light" : "dark"} tiles={pickTiles(settings) === "none" ? "none" : "local"} />
    </>}
  </div>;
}
