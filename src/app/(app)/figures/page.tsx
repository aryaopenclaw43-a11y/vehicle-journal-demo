import Link from "next/link";
import { cookies } from "next/headers";
import { PageHeader } from "@/components/page-header";
import { currentFigures, figures } from "@/server/figures/registry";
import { possibleCauses } from "@/server/figures/attribution";
import { figureSeries } from "@/server/figures/history";
import { today } from "@/server/journal-data";
import { offsetDay } from "@/lib/timeline";
import { FigureCard } from "./figure-card";

export default async function FigureHistoryPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const [search, jar] = await Promise.all([searchParams, cookies()]);
  const ids = typeof search.id === "string" ? search.id.split(",").slice(0, 6) : [];
  const chosen = figures.filter((f) => ids.includes(f.id));
  const now = today();
  const demo = jar.get("demo")?.value === "1";
  const values = new Map(demo ? [] : (await currentFigures(chosen)).map((f) => [f.id, f.value]));
  return <div className="grid gap-4">
    <PageHeader title="Figure history" sub="Dashboard figures and their recorded readings." />
    {demo ? <p>Figure values are hidden in Demo.</p> : chosen.length ? await Promise.all(chosen.map(async (f) => {
      const [rows, explanation] = await Promise.all([figureSeries(f.id).catch(() => []), f.explain()]);
      const value = values.get(f.id) ?? null;
      const points = rows.filter((r) => r.day !== now).map((r) => ({ day: r.day, value: r.value, source: r.source === "recorded" ? "reconstructed from TeslaMate" : "saved snapshot" }));
      if (value != null) points.push({ day: now, value, source: "current dashboard reading" });
      const yesterday = rows.find((r) => r.day === offsetDay(now, -1));
      const prior = yesterday?.value;
      const moved = typeof prior === "number" && typeof value === "number" && prior !== value;
      const causes = moved && yesterday ? await possibleCauses(f.id, new Date(yesterday.captured_at)).catch(() => []) : [];
      return <FigureCard key={f.id} label={f.label} unit={f.unit} value={value} points={points} previousDay={offsetDay(now, -1)} causes={causes} {...explanation} />;
    })) : <ul className="grid gap-2 sm:grid-cols-2">{figures.map((f) => <li key={f.id}><Link className="flex min-h-11 items-center rounded-xl border bg-surface-1 px-3 text-champagne" href={`/figures?id=${f.id}`}>{f.label}</Link></li>)}</ul>}
  </div>;
}
