"use client";

import { type ReactNode, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { History } from "lucide-react";
import Link from "next/link";
import { Sheet } from "@/components/kit";
import { PlainDateField } from "@/components/kit/plain-date-field";
import { useDiscreet, useMotionAllowed } from "@/lib/motion-pref";
import { setRewind, setTimeOptions } from "./rewind-action";

export function RewindControl({ today, day, ghost = false }: { today: string; day?: string; ghost?: boolean }) {
  const [open, setOpen] = useState(false);
  const discreet = useDiscreet();
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener("journal-open-rewind", show);
    return () => window.removeEventListener("journal-open-rewind", show);
  }, []);
  useEffect(() => { if (day) setOpen(false); }, [day]);
  return <>
    <button type="button" aria-label="Open Rewind" aria-pressed={!!day} onClick={() => setOpen(true)} className="press grid size-11 shrink-0 place-items-center rounded-full text-text-2 hover:bg-surface-3">
      <History className="size-5" aria-hidden />
    </button>
    <Sheet open={open} onOpenChange={setOpen} title="Rewind">
      {discreet ? <p>Rewind is hidden in Privacy and Demo.</p> : <form action={setRewind} className="grid gap-3" onSubmit={() => setOpen(false)}>
        <PlainDateField label="Dashboard date" name="day" today={today} defaultValue={day ?? today} required className="min-h-11 w-full min-w-0 rounded-xl border px-3" />
        <button type="submit" className="min-h-11 rounded-xl border px-3">View date</button>
      </form>}
      {!discreet && !day && <div className="mt-3 grid gap-2">
        <form action={setTimeOptions}>
          <button type="submit" name="ghost-period" value={ghost ? "off" : "on"} aria-pressed={ghost} className="min-h-11 w-full rounded-xl border px-3">Ghost period {ghost ? "on" : "off"}</button>
        </form>
        <Link href="/mind/eras" onClick={() => setOpen(false)} className="flex min-h-11 items-center text-champagne">Eras and Time rail</Link>
      </div>}
    </Sheet>
  </>;
}

export function RewindView({ dateLabel, day, views }: { dateLabel: string; day: string; views: Record<string, ReactNode> }) {
  const path = usePathname();
  const motion = useMotionAllowed();
  const discreet = useDiscreet();
  return <section className="relative grid min-w-0 gap-4">
    {motion && <div aria-hidden className="pointer-events-none absolute inset-0 z-10 rounded-xl opacity-[0.12]"
      style={{ background: "repeating-linear-gradient(transparent 0 3px, var(--champagne) 3px 4px)" }} />}
    <header className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${motion ? "bg-champagne/10" : "bg-surface-1"}`}>
      <h1 className="t-headline">Viewing {dateLabel}</h1>
      <form action={setRewind}><button type="submit" className="min-h-11 rounded-xl border px-3" name="day" value="today">Return to today</button></form>
      {motion && <time aria-hidden dateTime={day} className="w-full text-right font-mono text-xs tracking-widest text-champagne">{day} · REWIND</time>}
    </header>
    {discreet ? <p>The recorded dashboard is hidden in Privacy and Demo.</p> : views[path] ?? <p>This page does not rewind.</p>}
  </section>;
}
