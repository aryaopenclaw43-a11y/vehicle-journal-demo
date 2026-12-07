"use client";

import { useEffect, useRef, useState } from "react";
import { useMotionAllowed, writeDemo } from "@/lib/motion-pref";

const stops = ["The Big Number", "Light Trails", "Showroom", "Collector cards", "Metro map", "Year blanket"];
const interval = 8_000;
const temperatures = ["#446fa4", "#6a98bd", "#80a9a0", "#d4a45d", "#d07a4b"];

function SampleReplay({ playing }: { playing: boolean }) {
  const motion = useMotionAllowed();
  const graph = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (playing && motion) graph.current?.unpauseAnimations();
    else graph.current?.pauseAnimations();
  }, [playing, motion]);
  const path = "M25 112H85L124 80H176L209 48H273";
  return <svg ref={graph} viewBox="0 0 300 150" role="img" aria-label="Light Trails replay of a sample drive" className="mx-auto h-40 w-full">
    <path d={path} fill="none" stroke="#76aacc" strokeWidth="5" strokeLinecap="round" />
    {motion && <circle r="7" fill="#faf0dc">
      <animateMotion path={path} dur="6s" fill="freeze" />
    </circle>}
  </svg>;
}

function Preview({ step, playing }: { step: number; playing: boolean }) {
  switch (step) {
    case 0:
      return <div className="grid place-content-center text-center">
        <strong className="text-7xl tracking-tight text-champagne">78%</strong><p>Battery · 286 km of range</p>
      </div>;
    case 1:
      return <SampleReplay playing={playing} />;
    case 4:
      return <svg className="mx-auto h-40 w-full" viewBox="0 0 300 150" role="img" aria-label="Sample metro diagram with three stations">
        <path d="M25 112H78L145 45H273" fill="none" stroke="#e9bd70" strokeWidth="5" strokeLinecap="round" />
        <path d="M78 112L120 70H198L235 107" fill="none" stroke="#76aacc" strokeWidth="5" strokeLinecap="round" />
        {[ [25, 112], [145, 45], [273, 45] ].map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r="6" fill="#faf0dc" />)}
      </svg>;
    case 2:
      return <img src="/views/showroom/rear-three-quarter-720.webp" alt="Model 3 in the Showroom" className="mx-auto max-h-48 w-full rounded-xl object-contain" />;
    case 3:
      return <dl className="grid grid-cols-2 gap-3 text-center">
        <div className="rounded-xl border p-4"><dt>Longest drive</dt><dd className="font-semibold text-champagne">184 km</dd></div>
        <div className="rounded-xl border p-4"><dt>Most efficient</dt><dd className="font-semibold text-champagne">104 Wh/km</dd></div>
      </dl>;
    default:
      return <div>
        <div className="grid grid-cols-12 gap-1" aria-hidden="true">
          {Array.from({ length: 96 }, (_, cell) => {
            const warmth = 3 - Math.abs(6 - cell % 12) + Math.floor(cell / 12) % 3;
            const color = temperatures[Math.max(0, Math.min(temperatures.length - 1, warmth))];
            return <span key={cell} className="aspect-square rounded-sm" style={{ backgroundColor: color }} />;
          })}
        </div>
        <p className="mt-2 text-sm text-text-2">Sample driving days, from blue for cold to orange for warm.</p>
      </div>;
  }
}

export function DemoTour() {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const previousDemo = useRef<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const finished = step === stops.length - 1;

  useEffect(() => {
    if (!open || paused || finished) return;
    const timer = window.setTimeout(() => {
      if (!document.hidden) setStep(step + 1);
      else setPaused(true);
    }, interval);
    return () => window.clearTimeout(timer);
  }, [open, paused, step, finished]);

  useEffect(() => () => {
    if (previousDemo.current !== null) writeDemo(previousDemo.current);
  }, []);

  function start() {
    if (!dialog.current || dialog.current.open) return;
    previousDemo.current = document.cookie.split(";").some((cookie) => cookie.trim() === "demo=1");
    writeDemo(true);
    setStep(0);
    setPaused(false);
    dialog.current.showModal();
    setOpen(true);
  }

  function restore() {
    if (previousDemo.current !== null) writeDemo(previousDemo.current);
    previousDemo.current = null;
    setOpen(false);
    opener.current?.focus();
  }

  return <>
    <button ref={opener} type="button" onClick={start} className="min-h-11 rounded-full border px-3 text-sm">Start Demo tour</button>
    <dialog ref={dialog} onClose={restore} aria-label="Journal Demo tour"
      onKeyDownCapture={(event) => {
        if (event.target instanceof HTMLElement && event.target.hasAttribute("data-tour-play") && ["Enter", " "].includes(event.key)) return;
        setPaused(true);
      }}
      onPointerDown={(event) => {
        if (event.target instanceof HTMLElement && event.target.hasAttribute("data-tour-play")) return;
        setPaused(true);
      }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[min(92vw,36rem)] rounded-2xl border bg-surface-1 p-5 text-foreground backdrop:bg-black">
      <div className="grid gap-4">
        <p className="text-sm text-text-2">Demo tour · Sample data</p>
        <h2 className="t-title-2" aria-live="polite">{stops[step]}</h2>
        <Preview step={step} playing={open && !paused} />
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)} className="min-h-11 rounded-lg border px-3 disabled:opacity-40">Previous</button>
          <button type="button" disabled={finished} onClick={() => setStep(step + 1)} className="min-h-11 rounded-lg border px-3 disabled:opacity-40">Next</button>
          {!finished && <button type="button" data-tour-play onClick={() => setPaused((value) => !value)} className="min-h-11 rounded-lg border px-3">{paused ? "Resume" : "Pause"}</button>}
          <button type="button" onClick={() => dialog.current?.close()} className="min-h-11 rounded-lg border px-3">End tour</button>
        </div>
      </div>
    </dialog>
  </>;
}
