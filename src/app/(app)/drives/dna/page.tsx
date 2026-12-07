import { cookies } from "next/headers";
import { Card, InfoButton } from "@/components/kit";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { PageHeader } from "@/components/page-header";
import { getDrivingDNA, spokes } from "@/server/driving-dna";

const colors = ["var(--champagne)", "var(--info)", "var(--good)", "var(--warn)"];
const point = (i: number, radius: number) => {
  const angle = i * Math.PI * 2 / spokes.length;
  return [120 + Math.sin(angle) * radius, 120 - Math.cos(angle) * radius];
};

export default async function DrivingDNA() {
  const demo = (await cookies()).get("demo")?.value === "1";
  const seasons = demo ? [] : await getDrivingDNA().catch(() => null);
  return <div className="grid gap-4">
    <PageHeader title="Driving DNA" sub="A seasonal portrait of recorded driving." info={<InfoButton title="Reading the portrait"><p>Each spoke has its own scale. It is a portrait, not a score. A missing reading breaks the line. Each season needs at least three indexed drives.</p></InfoButton>} />
    {demo ? <p>Driving DNA is hidden in Demo.</p> : <DiscreetPanel>
      {!seasons ? <p role="alert">The track index is unavailable. Try again later.</p> : !seasons.some((s) => s.count >= 3) ? <p className="text-text-2">At least three indexed drives in a season are needed here.</p> : <>
        <Card title="The last four recorded seasons">
          <svg className="mx-auto w-full max-w-80" viewBox="0 0 240 240" aria-hidden="true">
            {[28, 56, 84].map((r) => <polygon key={r} points={spokes.map((_, i) => point(i, r).join(",")).join(" ")} stroke="var(--separator)" fill="none" />)}
            {spokes.map((s, i) => { const [x, y] = point(i, 84), [tx, ty] = point(i, 102); return <g key={s.label}><line x1={120} y1={120} x2={x} y2={y} stroke="var(--separator)" /><text x={tx} y={ty} textAnchor="middle" dominantBaseline="central" fill="currentColor" fontSize="11">{i + 1}</text></g>; })}
            {seasons.map((s, layer) => s.values.map((value, i) => {
              const j = (i + 1) % spokes.length, next = s.values[j];
              if (value == null) return null;
              const [x, y] = point(i, 84 * Math.min(1, value / spokes[i].scale));
              const [nx, ny] = point(j, 84 * Math.min(1, (next ?? 0) / spokes[j].scale));
              return <g key={`${s.name}-${i}`} stroke={colors[layer]} fill={colors[layer]}>{next != null && <line x1={x} y1={y} x2={nx} y2={ny} strokeWidth="2" />}<circle cx={x} cy={y} r={2.5} /></g>;
            }))}
          </svg>
          <ul className="flex flex-wrap gap-3">{seasons.map((s, i) => <li key={s.name} className="text-sm"><span aria-hidden="true" style={{ color: colors[i] }}>● </span>{s.name} · {s.count} drives</li>)}</ul>
        </Card>
        <Card title="What each spoke measures"><ol className="grid gap-3">{spokes.map((s, i) => <li key={s.label} className="border-b pb-2">
          <div className="flex items-center gap-1"><strong>{i + 1}. {s.label}</strong><InfoButton title={s.label}><p>{s.note} The outer ring is {s.scale} {s.unit}; higher values are still shown below.</p></InfoButton></div>
          <ul className="grid gap-1 text-sm text-text-2 sm:grid-cols-2">{seasons.map((season) => <li key={season.name}>{season.name}: {season.values[i] == null ? "Too little data" : `${season.values[i]?.toFixed(1)} ${s.unit}`}</li>)}</ul>
        </li>)}</ol></Card>
      </>}
    </DiscreetPanel>}
  </div>;
}
