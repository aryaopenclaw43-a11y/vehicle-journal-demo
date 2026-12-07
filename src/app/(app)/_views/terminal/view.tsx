"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type KeyboardEvent, useEffect, useState, useTransition } from "react";

import { Btn } from "@/components/kit";
import { useDiscreet, useHideAmounts, useMotionAllowed } from "@/lib/motion-pref";

export type TerminalRow = { id: string; label: string; unit: string; value: string | number | null; group: string; kind: string; trend: (number | null)[] };

function Sparkline({ series }: { series: readonly (number | null)[] }) {
  const readings = series.filter((value) => value !== null);
  if (readings.length < 2) return null;
  const low = Math.min(...readings);
  const high = Math.max(...readings);
  const x = (index: number) => 2 + index * 44 / (series.length - 1);
  const y = (value: number) => high === low ? 9 : 16 - (value - low) * 14 / (high - low);
  const path = series.map((value, i) => value === null ? "" : `${series[i - 1] == null ? "M" : "L"}${x(i)} ${y(value)}`).join(" ");
  return <svg viewBox="0 0 48 18" className="hidden h-4 w-10 shrink-0 text-amber-300 lg:block" role="img" aria-label="Saved readings over the last two weeks" data-private>
    <path d={path} fill="none" stroke="currentColor" />
    {series.map((value, i) => value === null ? null : <circle key={x(i)} cx={x(i)} cy={y(value)} r="1.1" fill="currentColor" />)}
  </svg>;
}

/**
 * The Terminal (work order 8, item 105, first version): every registered figure on one dense amber-on-black screen, each line a link to its history page.
 * The values are the registry's current readings, nothing recomputed. Money figures become dots with Hide amounts and Privacy.
 * Arrow keys move between figures while focus is in the list; Enter follows the focused link.
 */
export function TerminalView({ rows }: { rows: TerminalRow[] }) {
  const router = useRouter();
  const [pending, refresh] = useTransition();
  const hideAmounts = useHideAmounts();
  const discreet = useDiscreet();
  const mask = hideAmounts || discreet;
  useEffect(() => {
    if (discreet) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [discreet, router]);
  const show = (r: TerminalRow) => {
    if (r.value == null) return "--";
    if (mask && isMoney(r)) return "•••";
    return typeof r.value === "number" ? `${Number.isInteger(r.value) ? r.value : r.value.toFixed(2)}` : r.value;
  };
  const moveFocus = (event: KeyboardEvent<HTMLUListElement>) => {
    if (!["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"].includes(event.key)) return;
    if (!(event.target instanceof HTMLAnchorElement)) return;
    const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>("a"));
    const current = links.indexOf(event.target);
    if (current < 0) return;
    const delta = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : -1;
    const next = Math.max(0, Math.min(links.length - 1, current + delta));
    event.preventDefault();
    links[next]?.focus();
  };
  return (
    <section className="mx-auto w-full max-w-4xl rounded-xl border border-amber-900/60 bg-black p-4 font-mono text-sm leading-relaxed text-amber-400 sm:p-6" aria-label="Every dashboard figure">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-amber-300">MODEL 3 JOURNAL {"//"} FIGURES {"//"} {rows.length} REGISTERED</p>
        {!discreet && <Btn disabled={pending} onClick={() => refresh(() => router.refresh())}>Refresh figures</Btn>}
      </div>
      <ul className="grid gap-x-8 sm:grid-cols-2" onKeyDown={moveFocus}>
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/figures?id=${r.id}`} className="flex min-h-11 items-center gap-2 py-0.5 hover:bg-amber-400/10 hover:text-amber-200">
              <span className="min-w-0 flex-1 truncate">{r.label.toUpperCase()}</span>
              {!discreet && !(hideAmounts && isMoney(r)) && <Sparkline series={r.trend} />}
              <TerminalValue value={show(r)} unit={r.value != null ? r.unit : ""} masked={discreet || (hideAmounts && isMoney(r))} />
              <span className="w-4 text-amber-700" title={r.kind}>
                {r.kind[0].toUpperCase()}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-amber-700">M measured · E entered · D derived · S estimate. Use the arrow keys to move between figures and Enter to open a history.</p>
    </section>
  );
}

function TerminalValue({ value, unit, masked }: { value: string; unit: string; masked: boolean }) {
  const motion = useMotionAllowed();
  const [reading, setReading] = useState({ value, masked, changed: false });
  if (reading.value !== value || reading.masked !== masked) {
    setReading({ value, masked, changed: !reading.masked && !masked && motion });
  }
  return (
    <span key={value} className={reading.changed && motion && !masked ? "terminal-value-change text-amber-200" : "text-amber-200"}
      onAnimationEnd={() => setReading({ value, masked, changed: false })} data-private>
      {value} {unit}
    </span>
  );
}

function isMoney(row: TerminalRow) {
  return row.group === "money" || row.unit === "CAD" || row.unit === "$";
}
