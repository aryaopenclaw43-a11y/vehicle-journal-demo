"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { useDiscreet, useGarageFull, useHideAmounts, useMotionAllowed } from "@/lib/motion-pref";

type Piece = readonly [id: string, x: number, y: number, width: number, height: number];
type Frame = { id: string; label: string; at: number; line: string; pieces: readonly Piece[] };
const FRAMES: readonly Frame[] = [
  { id: "body", label: "Body shell", at: 10, line: "The bare body with its pillars and wheel arches.", pieces: [["underbody", 19, 53, 64, 20], ["body-shell", 18, 20, 66, 48]] },
  { id: "glass", label: "Glass", at: 10, line: "Windshield, roof glass and rear glass.", pieces: [["glass-windshield", 32, 25, 25, 14], ["glass-roof", 49, 17, 33, 15], ["glass-rear", 64, 21, 20, 12]] },
  { id: "doors-left", label: "Left doors", at: 25, line: "Front and rear doors, left side.", pieces: [["door-fl", 22, 39, 24, 26], ["door-rl", 41, 35, 22, 25]] },
  { id: "doors-right", label: "Right doors", at: 25, line: "Front and rear doors, right side.", pieces: [["door-fr", 46, 30, 22, 22], ["door-rr", 62, 27, 18, 20]] },
  { id: "hood-trunk", label: "Hood and trunk", at: 40, line: "The hood and the trunk lid.", pieces: [["hood", 17, 38, 26, 13], ["trunk-lid", 67, 24, 19, 11]] },
  { id: "lights", label: "Lights", at: 50, line: "Two headlights and two taillights.", pieces: [["headlight-l", 17, 48, 12, 7], ["headlight-r", 30, 45, 10, 6], ["taillight-l", 74, 29, 10, 6], ["taillight-r", 81, 26, 7, 5]] },
  { id: "seats", label: "Seats", at: 50, line: "Two front seats and the rear bench.", pieces: [["seats-front", 40, 30, 20, 22], ["seats-rear", 54, 25, 21, 19]] },
  { id: "dashboard", label: "Dashboard and screen", at: 65, line: "The dashboard, steering wheel, centre console and screen.", pieces: [["dashboard", 31, 33, 22, 11], ["steering-wheel", 35, 36, 9, 10], ["center-console", 42, 38, 10, 10], ["screen", 41, 35, 7, 7]] },
  { id: "heat-pump", label: "Heat pump", at: 65, line: "The radiator, heat pump and coolant plumbing.", pieces: [["radiator", 22, 55, 14, 11], ["heat-pump", 31, 51, 14, 13], ["coolant-lines", 38, 48, 30, 7]] },
  { id: "wiring", label: "Wiring and low-voltage battery", at: 80, line: "The wiring looms, the car computer and the low-voltage battery.", pieces: [["wiring", 28, 43, 48, 11], ["computer", 38, 51, 10, 8], ["battery-lv", 48, 49, 10, 10]] },
  { id: "chassis", label: "Wheels and suspension", at: 80, line: "Four wheels with tires, both suspensions and the brakes.", pieces: [["wheel-fr", 22, 51, 13, 23], ["wheel-rr", 66, 43, 12, 21], ["suspension-front", 26, 53, 24, 12], ["suspension-rear", 59, 47, 23, 13], ["brake-fl", 29, 56, 13, 15], ["brake-fr", 25, 53, 9, 13], ["brake-rl", 72, 49, 11, 14], ["brake-rr", 68, 46, 9, 12], ["wheel-fl", 24, 55, 16, 25], ["wheel-rl", 69, 48, 14, 23]] },
  { id: "power", label: "Battery and drive unit", at: 100, line: "The battery pack and the rear drive unit.", pieces: [["battery-pack", 28, 52, 47, 19], ["drive-unit", 61, 49, 18, 15]] },
];

const art = (id: string) => `/views/anatomy/parts/${id}.webp`;

// Back-to-front order for the assembled illustration.
const ORDER = ["body", "heat-pump", "power", "wiring", "seats", "dashboard", "doors-right", "glass", "doors-left", "hood-trunk", "lights", "chassis"];
const ASSEMBLY_ORDER = ORDER.map((id) => FRAMES.find((frame) => frame.id === id)).filter((frame) => frame !== undefined);

export function ModelKit({ paidPct }: { paidPct: number | null }) {
  const full = useGarageFull();
  const discreet = useDiscreet();
  const hide = useHideAmounts();
  const motion = useMotionAllowed();
  const preview = full || discreet || hide || paidPct == null;
  const pct = preview ? 100 : (paidPct ?? 0);
  const progress = discreet || hide ? "Paid off: •••" : paidPct == null ? "Paid-off figure unavailable" : `${Math.round(paidPct)}% paid off`;
  const built = FRAMES.filter((frame) => pct >= frame.at);
  const next = FRAMES.find((frame) => pct < frame.at);
  const [selected, setSelected] = useState<string | null>(null);
  const [replay, setReplay] = useState(0);
  const chosen = FRAMES.find((frame) => frame.id === selected);
  const board = useRef<HTMLDivElement>(null);
  const previous = useRef({ pct, preview, replay });

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { pct, preview, replay };
    if (!motion || !board.current) return;

    const replayed = replay !== before.replay && chosen && pct >= chosen.at ? [chosen] : [];
    const earned = preview || before.preview ? [] : FRAMES.filter((frame) => before.pct < frame.at && frame.at <= pct);
    const frames = new Set([...replayed, ...earned]);
    const animations: Animation[] = [];
    for (const frame of frames) {
      frame.pieces.forEach(([id], index) => {
        const tray = board.current?.querySelector(`[data-tray-piece="${id}"]`);
        const model = board.current?.querySelector(`[data-model-piece="${id}"]`);
        if (!tray || !model) return;
        const from = tray.getBoundingClientRect();
        const to = model.getBoundingClientRect();
        if (!to.width || !to.height) return;
        animations.push(model.animate([
          { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`, opacity: 0.65 },
          { transform: "none", opacity: 1 },
        ], { duration: 560, delay: Math.min(180, index * 32), easing: "cubic-bezier(.2,.65,.2,1)", fill: "backwards" }));
      });
    }
    return () => { for (const animation of animations) animation.cancel(); };
  }, [chosen, motion, pct, preview, replay]);

  return (
    <div ref={board} className="mx-auto grid w-full max-w-6xl gap-3">
      <div className="grid gap-3 lg:grid-cols-2">
        <fieldset className="order-2 grid min-w-0 grid-cols-3 gap-2 rounded-[28px] border bg-surface-1 p-3 lg:order-none" aria-label="Parts trays">
          {FRAMES.map((frame) => {
            const isBuilt = pct >= frame.at;
            return (
              <button
                key={frame.id}
                type="button"
                aria-pressed={selected === frame.id}
                onClick={() => setSelected(frame.id)}
                className="press grid min-h-11 min-w-0 gap-1 rounded-xl border border-text-3/25 bg-surface-2 p-1.5 text-left focus-visible:outline-2 focus-visible:outline-champagne"
              >
                <span className={`grid aspect-[2/1] grid-cols-3 place-content-center gap-0.5 ${isBuilt ? "invisible" : ""}`} aria-hidden="true">
                  {frame.pieces.map(([id]) => (
                    // biome-ignore lint/performance/noImgElement: local cutouts in fixed-size trays
                    <img alt="" key={id} data-tray-piece={id} src={art(id)} className="size-full max-h-7 object-contain" />
                  ))}
                </span>
                <span className="text-xs leading-tight">{frame.label}</span>
                {isBuilt ? <span className="text-[10px] text-text-3">On the model</span> : null}
              </button>
            );
          })}
        </fieldset>
        <figure className="relative order-1 grid min-h-60 rounded-[28px] border bg-[radial-gradient(ellipse_at_center,#35404b,#151a20_72%)] text-white lg:order-none">
          <div className="relative aspect-video self-center" aria-hidden="true">
            {ASSEMBLY_ORDER.filter((frame) => pct >= frame.at).flatMap(({ pieces }) =>
              pieces.map(([id, x, y, width, height]) => (
                // biome-ignore lint/performance/noImgElement: local cutouts positioned at the assembly coordinates
                <img
                  key={id} alt="" data-model-piece={id} src={art(id)}
                  className="pointer-events-none absolute origin-top-left object-contain"
                  style={{ left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%` }}
                />
              )),
            )}
          </div>
          <figcaption className="t-footnote self-end px-3 py-2 text-white">
            {preview ? "Full kit preview" : `${built.length} of ${FRAMES.length} frames built`} · {progress}
          </figcaption>
        </figure>
      </div>
      <p className="t-subhead text-text-2">
        {next ? `Next, at ${next.at}%: the ${next.label.toLowerCase()} frame comes off its tray. ` : ""}Generated illustrations.
      </p>
      {chosen ? (
        <div className="rounded-2xl border bg-surface-1 p-4">
          <p className="t-headline">{chosen.label}</p>
          <p className="t-subhead mt-1 text-text-2">
            {chosen.line} {preview ? `Unlocks at ${chosen.at}% paid off.` : pct >= chosen.at ? "Built." : `It arrives at ${chosen.at}% paid off.`}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {motion && pct >= chosen.at ? (
              <button type="button" onClick={() => setReplay(replay + 1)} className="press min-h-11 rounded-full border px-3 text-sm">
                Replay assembly
              </button>
            ) : null}
            <button type="button" onClick={() => setSelected(null)} className="press min-h-11 rounded-full border px-3 text-sm">
              Close
            </button>
          </div>
        </div>
      ) : null}
      <details className="rounded-2xl border bg-surface-1 px-4 py-2">
        <summary className="press min-h-11 cursor-pointer py-3 text-sm font-semibold">All twelve frames as a list</summary>
        <ul className="grid gap-1 pb-2 sm:grid-cols-2">
          {FRAMES.map((frame) => (
            <li key={frame.id}>
              <button type="button" onClick={() => setSelected(frame.id)} className="press t-subhead min-h-11 w-full rounded-lg px-3 text-left hover:bg-surface-2">
                {frame.label} <span className="text-text-3">· {!preview && pct >= frame.at ? "built" : `at ${frame.at}%`}</span>
              </button>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
