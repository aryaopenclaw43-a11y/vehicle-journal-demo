"use client";

import { useEffect, useLayoutEffect, useState } from "react";

import { usePathname } from "next/navigation";

import { Btn } from "@/components/kit";

import { setTourSeen } from "../tour-actions";

type Step = { title: string; body: string; find: () => HTMLElement | null };

const visible = (e: Element | null): HTMLElement | null => {
  if (!(e instanceof HTMLElement)) return null;
  const r = e.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? e : null;
};
const firstVisible = (sel: string) => [...document.querySelectorAll(sel)].map(visible).find(Boolean) ?? null;

const STEPS: Step[] = [
  { title: "Your car, right now", body: "Battery, range and the car itself. Everything below is a card; Edit Home lets you reorder or hide them.", find: () => visible(document.querySelector("main h1.sr-only")?.closest("section") ?? null) },
  { title: "Five areas", body: "Home, Drives, Money, Car and Settings. Everything else lives inside one of these.", find: () => firstVisible('nav[aria-label], [data-sidebar="sidebar"] nav, [data-sidebar="menu"]') ?? firstVisible("nav") },
  { title: "Add anything fast", body: "The plus button adds Uber earnings, an expense or a note from any page.", find: () => firstVisible('button[aria-label="Quick add"]') },
  { title: "Search and ask", body: "Search pages and settings, or ask a plain question such as how much you spent charging in October.", find: () => firstVisible('button[aria-label^="Search pages"]') },
  { title: "Show the math", body: "Every number has an i. Tap it to see where the number comes from, step by step.", find: () => firstVisible('button[aria-label^="About"]') },
];

/**
 * U2: five short tips, shown once. "Skip" ends it at any time. The "seen" flag is saved in the journal settings,
 * so it follows you to every device. Replay it from Settings, Appearance.
 */
export function Tour({ seen }: { seen: boolean }) {
  const path = usePathname();
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  useEffect(() => {
    // Only on Home, once the page has had a moment to draw.
    if (seen || path !== "/") {
      setOpen(false);
      return;
    }
    const t = window.setTimeout(() => setOpen(true), 1200);
    return () => window.clearTimeout(t);
  }, [seen, path]);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const el = STEPS[step].find();
      if (!el) return setBox(null);
      el.scrollIntoView({ block: "center", behavior: "auto" });
      const r = el.getBoundingClientRect();
      setBox({ x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, step]);

  if (!open) return null;
  const last = step === STEPS.length - 1;
  const finish = () => {
    setOpen(false);
    void setTourSeen(true);
  };

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="First-time tour">
      {/* A dim layer with a ring around the thing being described. */}
      <div className="absolute inset-0 bg-black/45" onClick={finish} aria-hidden />
      {box && <div aria-hidden className="pointer-events-none absolute rounded-[16px] ring-2 ring-champagne" style={{ left: box.x, top: box.y, width: box.w, height: box.h, boxShadow: "0 0 0 9999px rgba(0,0,0,0.0)" }} />}
      <div className="absolute inset-x-4 bottom-4 mx-auto max-w-md rounded-[24px] border bg-surface-1 p-5 shadow-[var(--shadow-float)] md:bottom-8" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
        <p className="t-caption text-text-3">
          Tip {step + 1} of {STEPS.length}
        </p>
        <h2 className="t-title-2 mt-1">{STEPS[step].title}</h2>
        <p className="t-body mt-1 text-text-2">{STEPS[step].body}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <Btn onClick={finish}>Skip</Btn>
          <div className="flex gap-2">
            {step > 0 && <Btn onClick={() => setStep((s) => s - 1)}>Back</Btn>}
            <Btn variant="primary" onClick={() => (last ? finish() : setStep((s) => s + 1))}>
              {last ? "Done" : "Next"}
            </Btn>
          </div>
        </div>
      </div>
    </div>
  );
}
