"use client";

import { createContext, type ReactNode, useContext, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useDiscreet } from "@/lib/motion-pref";
import { type Era, eraColors, eraOn } from "@/lib/eras";
import { type PagePeriod, pagePeriod, railSpan } from "@/lib/page-period";
import { offsetDay } from "@/lib/timeline";
import { setRewind } from "./rewind-action";

type Timeline = { eras: Era[]; start: string; marks: string[] };
const context = createContext<Timeline | null>(null);
const epoch = (day: string) => Date.parse(day) / 86_400_000;

export function EraMark({ day }: { day: string }) {
  const timeline = useContext(context);
  const discreet = useDiscreet();
  const era = timeline && !discreet ? eraOn(timeline.eras, day) : null;
  if (!era) return null;
  return <p className="min-w-0 break-words border-l-4 pl-2 text-sm text-text-2" style={{ borderColor: eraColors[era.color] }} data-private>{era.name}</p>;
}

export function TimeRail({ timeline, today, rewind, children }: { timeline: Timeline | null; today: string; rewind?: string; children: ReactNode }) {
  const path = usePathname();
  const params = useSearchParams();
  const discreet = useDiscreet();
  const period = pagePeriod(path, (name) => params.get(name), today, rewind);
  return <context.Provider value={discreet ? null : timeline}>
    {children}
    {timeline && !discreet && <Rail key={`${rewind ?? today}:${path}`} timeline={timeline} current={rewind ?? today} today={today} period={period}
      supported={["/", "/money", "/battery", "/charging", "/drives"].includes(path)} />}
  </context.Provider>;
}

function Rail({ timeline, today, current, supported, period }: { timeline: Timeline; today: string; current: string; supported: boolean; period: PagePeriod | null }) {
  const { eras, start, marks } = timeline;
  const length = Math.max(1, epoch(today) - epoch(start));
  const percent = (day: string) => Math.max(0, Math.min(100, (epoch(day) - epoch(start)) * 100 / length));
  const [date, setDate] = useState(current);
  const span = period ? railSpan(period, start, today) : null;
  return <aside aria-label="Time rail" className="fixed right-1 top-20 z-30 hidden w-11 rounded-2xl border bg-surface-1 py-2 xl:block [@media(max-height:600px)]:hidden" data-private title={period && span ? `This page shows ${period.label}` : undefined}>
    {period && span && <p className="sr-only">This page shows {period.label}, marked on the rail.</p>}
    <form action={setRewind} className="relative mx-auto grid w-9 justify-items-center gap-1">
      <div className="absolute left-1 top-0 h-44 w-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
        {eras.map((era, index) => <span key={era.id} className="absolute inset-x-0" style={{
          top: `${percent(era.day)}%`, bottom: `${100 - percent(eras[index + 1]?.day ?? today)}%`, background: eraColors[era.color],
        }} />)}
        {marks.map((mark) => <span key={mark} className="absolute inset-x-0 h-px bg-foreground" style={{ top: `${percent(mark)}%` }} />)}
      </div>
      {span && <div className="pointer-events-none absolute left-0 top-0 h-44 w-3.5" aria-hidden data-page-period>
        <span className="absolute inset-x-0 min-h-1 rounded-[3px] border-2 border-champagne" style={{ top: `${span.top}%`, height: `${Math.max(0.01, span.bottom - span.top)}%` }} />
      </div>}
      <input type="range" aria-label="Date on the Time rail" aria-valuetext={date} min={0} max={length}
        value={Math.max(0, epoch(date) - epoch(start))} disabled={!supported} className="h-44 w-8 [direction:ltr] [writing-mode:vertical-lr] accent-champagne"
        onChange={(e) => setDate(offsetDay(start, Math.min(length, Number(e.target.value))))} title={date} />
      <input type="hidden" name="day" value={date} />
      <button type="submit" className="min-h-11 w-9 rounded-xl text-xs disabled:opacity-40" disabled={!supported} aria-label={`View ${date}`}>View</button>
    </form>
  </aside>;
}
