import { Card } from "@/components/kit/card";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { figures } from "@/server/figures/registry";
import { getDrives } from "@/server/drives";
import { TZ } from "@/server/journal-data";
import { formatFigure } from "@/lib/figure-format";
import { RewindView } from "./rewind";

export async function RewindData({ day }: { day: string }) {
  const [values, drives] = await Promise.all([
    Promise.all(figures.map(async (figure) => ({ figure, value: await figure.compute(day).catch(() => null) }))),
    getDrives(day, day).catch(() => null),
  ]);
  const dateLabel = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const completed = drives?.drives.filter((drive) => drive.end.toLocaleDateString("en-CA", { timeZone: TZ }) <= day) ?? [];
  const cards = (title: string, groups: string[]) => <Card title={title}>
    <DiscreetPanel>
      <dl className="grid gap-3 sm:grid-cols-2">
        {values.filter(({ figure }) => groups.includes(figure.page) || (groups.includes("money") && (figure.id.startsWith("month.") || figure.id.startsWith("money.")))).map(({ figure, value }) => <div className="min-w-0 rounded-xl border p-3" key={figure.id}>
          <dt className="text-sm text-text-2">{figure.label}</dt>
          <dd className="t-headline figure">{formatFigure(value, figure.unit)}</dd>
        </div>)}
      </dl>
      <p className="text-sm text-text-2">Shows saved snapshots or values that can be reconstructed from TeslaMate. A missing historical value is marked “Not recorded”.</p>
    </DiscreetPanel>
  </Card>;
  return <RewindView dateLabel={dateLabel} day={day} views={{
    "/": cards("Board figures", ["board"]),
    "/money": cards("Money figures", ["money"]),
    "/battery": cards("Battery figures", ["battery"]),
    "/charging": cards("Charging month figures", ["charging"]),
    "/drives": <Card title="Recorded drives">
      <DiscreetPanel>
        {drives == null ? <p>Saved drives are unavailable.</p> : completed.length ? <ol className="grid gap-2">{completed.map((drive) => <li key={drive.id} className="rounded-xl border p-3">
          <time dateTime={drive.start.toISOString()}>{drive.start.toLocaleTimeString("en-CA", { timeZone: TZ, hour: "numeric", minute: "2-digit" })}</time><p>{drive.km.toFixed(1)} km · {drive.minutes} min</p>
        </li>)}</ol> : <p>No completed drives recorded on this date.</p>}
      </DiscreetPanel>
    </Card>,
  }} />;
}
