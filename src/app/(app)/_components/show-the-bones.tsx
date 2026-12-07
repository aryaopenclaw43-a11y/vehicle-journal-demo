"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { avoidOverlap, type Box, onScreen, type Placement, placeNote } from "@/lib/bones-layout";
import { useDemo, useDiscreet, useHideAmounts } from "@/lib/motion-pref";

type Explained = { id: string; label: string; unit: string; simple: string; formula: string; inputs: { label: string; value: string | number | null }[] };
type Note = { key: string; items: Explained[]; card: Box; place: Placement };

const NOTE_W = 300;
const cache = new Map<string, Explained>();

const typing = (target: EventTarget | null) => target instanceof Element && !!target.closest("input, textarea, select, [contenteditable=true], [role=dialog]");
const show = (v: string | number | null) => (v == null ? "not recorded" : typeof v === "number" ? v.toLocaleString("en-CA", { maximumFractionDigits: 2 }) : v);

function cards() {
  const found = new Map<Element, Set<string>>();
  for (const marker of document.querySelectorAll<HTMLElement>("main [data-figure-ids]")) {
    const card = marker.closest("[data-focus-card]") ?? marker.closest("section");
    if (!card) continue;
    const ids = found.get(card) ?? new Set<string>();
    for (const id of (marker.dataset.figureIds ?? "").split(",")) if (id) ids.add(id);
    found.set(card, ids);
  }
  return found;
}

/**
 * Show the bones (work order 8, A1 item 7): hold B and the page turns to blueprint. Beside each card that shows registered figures,
 * a note draws the formula and its inputs with a leader line. Release B to return. Read-only: nothing underneath moves or changes.
 */
export function ShowTheBones() {
  const demo = useDemo();
  const discreet = useDiscreet();
  const hideAmounts = useHideAmounts();
  const [active, setActive] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [failed, setFailed] = useState(false);
  const [hiddenNotes, setHiddenNotes] = useState(0);
  const noteHeights = useRef(new Map<string, number>());
  const dirty = useRef(false);

  const layout = useCallback(() => {
    const view = { w: window.innerWidth, h: window.innerHeight };
    const next: Note[] = [];
    for (const [card, ids] of cards()) {
      const r = card.getBoundingClientRect();
      const box: Box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      if (!onScreen(box, view)) continue;
      const items = [...ids].flatMap((id) => cache.get(id) ?? []);
      if (!items.length) continue;
      const key = [...ids].join(",");
      next.push({ key, items, card: box, place: placeNote(box, { w: NOTE_W, h: noteHeights.current.get(key) ?? 120 }, view) });
    }
    const { shown, hidden } = avoidOverlap(
      next.map((n) => ({ key: n.key, x: n.place.x, y: n.place.y, w: NOTE_W, h: noteHeights.current.get(n.key) ?? 120, line: n.place.line })),
      view,
    );
    const byKey = new Map(shown.map((p) => [p.key, p]));
    setHiddenNotes(hidden);
    setNotes(next.flatMap((n) => {
      const p = byKey.get(n.key);
      return p ? [{ ...n, place: { ...n.place, x: p.x, y: p.y, line: p.line } }] : [];
    }));
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "b" || e.ctrlKey || e.metaKey || e.altKey || e.repeat || typing(e.target)) return;
      setActive(true);
    };
    const up = (e: KeyboardEvent) => { if (e.key.toLowerCase() === "b") setActive(false); };
    const off = () => setActive(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", off);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", off);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.bones = active ? "on" : "off";
    if (!active) {
      setNotes([]);
      return;
    }
    let live = true;
    let frame = 0;
    const redraw = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => live && layout()); };
    void (async () => {
      setFailed(false);
      const wanted = [...new Set([...cards().values()].flatMap((ids) => [...ids]))].filter((id) => !cache.has(id));
      if (wanted.length && !demo) {
        try {
          const response = await fetch(`/api/figures/explain?ids=${encodeURIComponent(wanted.join(","))}`, { cache: "no-store" });
          const rows = (await response.json()) as Explained[] | null;
          if (!response.ok || !Array.isArray(rows)) throw new Error("explain");
          for (const row of rows) cache.set(row.id, row);
        } catch {
          if (live) setFailed(true);
        }
      }
      if (live) layout();
    })();
    window.addEventListener("scroll", redraw, true);
    window.addEventListener("resize", redraw);
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", redraw, true);
      window.removeEventListener("resize", redraw);
      document.documentElement.dataset.bones = "off";
    };
  }, [active, demo, layout]);

  // Heights are only known after a first draw; place the notes again once with the measured sizes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs after each draw so measured heights are used
  useEffect(() => {
    if (active && dirty.current) { dirty.current = false; layout(); }
  }, [active, notes, layout]);

  const hideValues = discreet || hideAmounts;
  return (
    <>
      <p role="status" className="sr-only">{active ? (demo ? "Blueprint view on. Formulas are hidden in Demo." : "Blueprint view on. Formulas are drawn beside the figures. Release B to return.") : ""}</p>
      {active && (
        <div className="pointer-events-none fixed inset-0 z-[70]" data-private>
          <svg className="absolute inset-0 size-full" aria-hidden="true">
            {notes.map((n) => (
              <g key={n.key} stroke="#7cc4ff" fill="none" strokeWidth="1.5">
                <rect x={n.card.left} y={n.card.top} width={n.card.right - n.card.left} height={n.card.bottom - n.card.top} rx="12" strokeDasharray="6 4" />
                {n.place.line && <line x1={n.place.line.x1} y1={n.place.line.y1} x2={n.place.line.x2} y2={n.place.line.y2} />}
              </g>
            ))}
          </svg>
          {notes.map((n) => (
            <div
              key={n.key}
              ref={(el) => { if (el && noteHeights.current.get(n.key) !== el.offsetHeight) { noteHeights.current.set(n.key, el.offsetHeight); dirty.current = true; } }}
              className="absolute rounded-lg border border-[#7cc4ff] bg-[#071d3a] p-3 text-xs leading-snug text-[#cfe8ff]"
              style={{ left: n.place.x, top: n.place.y, width: NOTE_W }}
            >
              {n.items.map((item) => (
                <div key={item.id} className="mb-2 last:mb-0">
                  <p className="font-semibold text-white">{item.label}</p>
                  <p className="font-mono">{item.formula}</p>
                  {!hideValues && item.inputs.length > 0 && (
                    <dl className="mt-1 grid gap-0.5">
                      {item.inputs.slice(0, 4).map((row) => (
                        <div key={row.label} className="flex justify-between gap-2"><dt>{row.label}</dt><dd className="font-mono">{show(row.value)}</dd></div>
                      ))}
                    </dl>
                  )}
                </div>
              ))}
            </div>
          ))}
          {(failed || demo || !notes.length || hiddenNotes > 0) && (
            <p className="absolute right-1/2 bottom-4 translate-x-1/2 rounded-lg border border-[#7cc4ff] bg-[#071d3a] px-3 py-2 text-xs text-[#cfe8ff]">
              {demo ? "Formulas are hidden in Demo." : failed ? "The formulas could not be loaded." : hiddenNotes > 0 ? `${hiddenNotes} more ${hiddenNotes === 1 ? "note does" : "notes do"} not fit here. Scroll to see them.` : "No registered figures on this page."}
            </p>
          )}
        </div>
      )}
    </>
  );
}
