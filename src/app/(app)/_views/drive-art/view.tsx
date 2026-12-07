import type { DriveItem } from "@/server/drives";

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "UTC" });

/** Tree rings (work order 8, item 84, first version): one ring per month of recorded driving, the oldest in the middle, each ring as thick as that month's distance. */
export function TreeRings({ drives }: { drives: DriveItem[] }) {
  const byMonth = new Map<string, number>();
  for (const d of [...drives].sort((a, b) => a.start.getTime() - b.start.getTime())) {
    const k = day(d.start).slice(0, 7);
    byMonth.set(k, (byMonth.get(k) ?? 0) + d.km);
  }
  const months = [...byMonth];
  if (!months.length) return <p className="t-subhead text-text-2">No recorded drives yet, so no rings.</p>;
  const max = Math.max(...months.map(([, km]) => km));
  let r = 14;
  const rings = months.map(([k, km]) => {
    const w = 8 + (km / max) * 46;
    const ring = { k, km, r0: r, w };
    r += w + 2;
    return ring;
  });
  const size = r + 10;
  return (
    <div className="mx-auto grid max-w-xl gap-3">
      <h2 className="t-serif text-3xl">Tree rings</h2>
      <p className="t-subhead text-text-2">One ring for each month of recorded driving, oldest in the middle. A thicker ring is a month with more kilometres.</p>
      <svg viewBox={`${-size} ${-size} ${size * 2} ${size * 2}`} className="w-full" role="img" aria-label={`${months.length} rings, one per month of driving`}>
        <circle r={size - 4} fill="#1a120a" />
        {rings.map((g, i) => (
          <circle key={g.k} r={g.r0 + g.w / 2} fill="none" stroke={i % 2 ? "#a8743a" : "#c9965a"} strokeWidth={g.w} opacity={0.92}>
            <title>{`${MONTH[Number(g.k.slice(5)) - 1]} ${g.k.slice(0, 4)}: ${Math.round(g.km)} km`}</title>
          </circle>
        ))}
        <circle r="7" fill="#3a2410" />
      </svg>
      <ul className="grid grid-cols-2 gap-x-6 text-sm text-text-2 sm:grid-cols-3" aria-label="Rings as a list">
        {rings.map((g) => (
          <li key={g.k}>
            {MONTH[Number(g.k.slice(5)) - 1]} {g.k.slice(0, 4)}: {Math.round(g.km)} km
          </li>
        ))}
      </ul>
    </div>
  );
}

const ramp = (t: number) => {
  // blue (cold) to red (hot) through pale, t from -30 to +30 degrees C.
  const k = Math.max(0, Math.min(1, (t + 30) / 60));
  const stops: [number, number, number][] = [
    [40, 80, 190],
    [120, 180, 220],
    [230, 230, 220],
    [240, 180, 90],
    [200, 60, 50],
  ];
  const x = k * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const c = stops[i].map((v, j) => Math.round(v + (stops[i + 1][j] - v) * f));
  return `rgb(${c.join(",")})`;
};

/** Temperature blanket (work order 8, item 83, first version): every day as a knitted square, coloured by the average outside temperature of that day's drives. Grey is a day with no drive. */
export function Blanket({ drives }: { drives: DriveItem[] }) {
  if (!drives.length) return <p className="t-subhead text-text-2">No recorded drives yet, so no blanket.</p>;
  const perDay = new Map<string, { sum: number; km: number }>();
  for (const d of drives) {
    const k = day(d.start);
    const e = perDay.get(k) ?? { sum: 0, km: 0 };
    if (d.temp != null) {
      const w = Math.max(0.1, d.km);
      e.sum += d.temp * w;
      e.km += w;
    }
    perDay.set(k, e);
  }
  const sorted = [...drives].sort((a, b) => a.start.getTime() - b.start.getTime());
  const first = new Date(`${day(sorted[0].start)}T12:00:00Z`);
  const last = new Date(`${day(new Date())}T12:00:00Z`);
  const days: { k: string; t: number | null; drove: boolean }[] = [];
  for (let t = first.getTime(); t <= last.getTime(); t += 86_400_000) {
    const k = new Date(t).toISOString().slice(0, 10);
    const e = perDay.get(k);
    days.push({ k, t: e?.km ? e.sum / e.km : null, drove: e != null });
  }
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const cells: ((typeof days)[number] | null)[] = [...Array.from({ length: lead }, () => null), ...days];
  const weeks = Math.ceil(cells.length / 7);
  const cell = 14;
  const label = (d: (typeof days)[number]) => d.t == null ? (d.drove ? "Temperature unavailable" : "No drive") : `${Math.round(d.t)} °C`;
  return (
    <div className="mx-auto grid max-w-3xl gap-3">
      <h2 className="t-serif text-3xl">Temperature blanket</h2>
      <p className="t-subhead text-text-2">Every day from the first recorded drive, coloured by the average outside temperature while driving. Blue is cold and red is hot. Grey means no drive or no temperature reading.</p>
      <svg viewBox={`0 0 ${weeks * cell + 2} ${7 * cell + 2}`} className="w-full" role="img" aria-label="Temperature blanket">
        {cells.map((c, i) => {
          if (!c) return null;
          const wk = Math.floor(i / 7);
          const row = i % 7;
          return (
            <rect key={c.k} x={1 + wk * cell} y={1 + row * cell} width={cell - 1.5} height={cell - 1.5} rx="2" fill={c.t == null ? "#3a3a3a" : ramp(c.t)}>
              <title>{`${c.k}: ${label(c)}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="flex items-center gap-2 text-xs text-text-2" aria-hidden="true">
        <span>−30 °C</span>
        <span className="h-3 flex-1 rounded" style={{ background: `linear-gradient(to right, ${ramp(-30)}, ${ramp(-15)}, ${ramp(0)}, ${ramp(15)}, ${ramp(30)})` }} />
        <span>+30 °C</span>
      </div>
      <details className="rounded-2xl border bg-surface-1 px-4">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">Daily temperatures as a list</summary>
        <ul className="max-h-80 overflow-y-auto pb-3">
          {[...days].reverse().map((d) => (
            <li key={d.k} className="flex flex-wrap justify-between gap-x-4 border-b py-2 text-sm">
              <time dateTime={d.k}>{d.k}</time>
              <span>{label(d)}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
