import { cookies } from "next/headers";
import Link from "next/link";

import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { PageHeader } from "@/components/page-header";
import { offsetDay, validDay } from "@/lib/timeline";
import { getTimelineDays, today } from "@/server/timeline";

export default async function DailyCovers({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const [{ before }, jar] = await Promise.all([searchParams, cookies()]);
  const current = today();
  const to = before && validDay(before) && before <= current ? before : current;
  const from = offsetDay(to, -7);
  const demo = jar.get("demo")?.value === "1";
  const days = demo ? [] : (await getTimelineDays(from, to)).reverse().filter(({ active }) => active);
  return (
    <div className="grid gap-4">
      <PageHeader title="Daily covers" sub="Artwork drawn locally from the day’s driving and charging." />
      {demo ? <p>Daily covers are hidden in Demo.</p> : (
        <DiscreetPanel>
          <p className="text-sm text-text-2">{from} to {to}</p>
          <nav aria-label="Cover dates" className="flex flex-wrap gap-2">
            <Link href={`/mind/covers?before=${offsetDay(from, -1)}`} className="inline-flex min-h-11 items-center rounded-xl border px-3">Earlier days</Link>
            {to < current && <Link href="/mind/covers" className="inline-flex min-h-11 items-center rounded-xl border px-3">Latest days</Link>}
          </nav>
          {days.length ? <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {days.map(({ day }) => (
              <li key={day} className="min-w-0 overflow-hidden rounded-xl border bg-surface-1">
                <Link href={`/?day=${day}`} className="flex min-h-11 items-center px-3 text-sm font-semibold text-champagne"><time dateTime={day}>{day}</time></Link>
                {/* biome-ignore lint/performance/noImgElement: private local generated SVG, deliberately uncached */}
                <img src={`/api/daily-cover?day=${day}`} alt={`Artwork from the recorded activity on ${day}`} loading="lazy" width={900} height={1600} className="aspect-[4/5] w-full object-cover object-top" />
                <div className="grid gap-1 p-2 text-sm">
                  <a href={`/api/daily-cover?day=${day}&download=1`} className="inline-flex min-h-11 items-center text-champagne underline">Download wallpaper</a>
                </div>
              </li>
            ))}
          </ul> : <p>No completed drives or charges in these eight days.</p>}
        </DiscreetPanel>
      )}
    </div>
  );
}
