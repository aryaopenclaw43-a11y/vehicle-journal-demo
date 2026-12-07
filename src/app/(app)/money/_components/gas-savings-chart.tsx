type Row = { day: string; price: number | null; saved: number };

/** Weekly gas price (line, above) over weekly gas saved (bars, below) on one shared week axis, so a price rise lines up with the savings it caused. */
export function GasSavingsChart({ rows }: { rows: Row[] }) {
  const data = [...rows].sort((a, b) => a.day.localeCompare(b.day)).filter((r) => r.price != null || r.saved != null);
  if (data.length < 2) return null;
  const W = 600;
  const top = { y: 8, h: 90 };
  const bot = { y: 118, h: 80 };
  const step = W / data.length;
  const prices = data.map((r) => r.price).filter((p): p is number => p != null && Number.isFinite(p));
  const pMin = Math.min(...prices);
  const pMax = Math.max(...prices);
  const pSpan = pMax - pMin || 1;
  const sMax = Math.max(1, ...data.map((r) => (Number.isFinite(r.saved) ? r.saved : 0)));
  const x = (i: number) => step * i + step / 2;
  const path = data
    .flatMap((r, i) =>
      r.price == null || !Number.isFinite(r.price)
        ? []
        : [`${x(i).toFixed(1)},${(top.y + top.h - ((r.price - pMin) / pSpan) * top.h).toFixed(1)}`],
    )
    .join(" ");
  const first = data[0].day;
  const last = data[data.length - 1].day;
  return (
    <figure className="mb-3">
      <svg
        viewBox={`0 0 ${W} 214`}
        className="block h-auto w-full"
        role="img"
        aria-label={`Weekly gas price from ${first} to ${last}, above the gas saved each week. Prices ran from ${pMin.toFixed(2)} to ${pMax.toFixed(2)} dollars a litre.`}
      >
        <polyline
          points={path}
          fill="none"
          stroke="var(--champagne, #d9b46a)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {data.map((r, i) => {
          const h = (Math.max(0, Number.isFinite(r.saved) ? r.saved : 0) / sMax) * bot.h;
          return (
            <rect
              key={r.day}
              x={x(i) - step * 0.35}
              y={bot.y + bot.h - h}
              width={step * 0.7}
              height={h}
              rx="2"
              fill="var(--good, #4caf7a)"
              opacity="0.8"
            />
          );
        })}
        <text x="0" y="211" fontSize="17" fill="var(--text-2, #999)">
          {first}
        </text>
        <text x={W} y="211" fontSize="17" textAnchor="end" fill="var(--text-2, #999)">
          {last}
        </text>
      </svg>
      <figcaption className="t-footnote text-text-2">
        Line: gas price, ${pMin.toFixed(2)} to ${pMax.toFixed(2)} per litre. Bars: gas saved each week, up to $
        {sMax.toFixed(0)}. Saved amounts are an estimate. Prices are the NRCan weekly series.
      </figcaption>
    </figure>
  );
}
