"use client";

import { useEffect, useRef } from "react";

import { useFeed } from "@/components/live/feed-status";
import { useCar } from "@/components/views/use-car";
import { tone } from "@/lib/feedback";
import { useMotionAllowed } from "@/lib/motion-pref";
import type { CarSnapshot } from "@/server/snapshot";

// A 5 x 7 dot font for digits and the few letters this wall needs.
const FONT: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  ":": ["00000", "00100", "00100", "00000", "00100", "00100", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};
const COLS = 5;
const ROWS = 7;

function bitmap(lines: string[]): boolean[][] {
  // Each line is centred in a fixed 30-column field; lines stack with a one-row gap.
  const width = 30;
  const out: boolean[][] = [];
  for (const line of lines) {
    const glyphs = [...line].map((c) => FONT[c] ?? FONT[" "]);
    const textW = glyphs.length * (COLS + 1) - 1;
    const left = Math.max(0, Math.floor((width - textW) / 2));
    for (let r = 0; r < ROWS; r++) {
      const row = Array<boolean>(width).fill(false);
      glyphs.forEach((g, gi) => {
        for (let c = 0; c < COLS; c++) {
          const x = left + gi * (COLS + 1) + c;
          if (x < width) row[x] = g[r][c] === "1";
        }
      });
      out.push(row);
    }
    out.push(Array<boolean>(width).fill(false));
  }
  out.pop();
  return out;
}

/**
 * Flip-dot wall (work order 8, item 109, first version): a wall of round discs that flip between a dark side and a bright side to show the battery percent and
 * the range. Discs turn when a reading changes and are still with motion off.
 */
export function FlipDotView({ snapshot }: { snapshot: CarSnapshot }) {
  const reachable = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  return (
    <FlipDotPanel battery={car.battery} range={car.range} note={reachable ? "Live values." : "Saved values (the car is not reporting live)."} />
  );
}

export function FlipDotPanel({ battery, range, clock, note }: {
  battery: number | null;
  range: number | null;
  clock?: string;
  note: string;
}) {
  const motion = useMotionAllowed();
  const ref = useRef<HTMLCanvasElement>(null);
  const state = useRef<{ cur: number[][]; target: number[][] } | null>(null);
  const lastReading = useRef<string | null>(null);
  const lastTick = useRef(-Infinity);
  const pct = battery == null ? "--" : String(Math.round(battery));
  const km = range == null ? "--" : String(Math.round(range));
  const batteryText = battery == null ? "Battery reading unavailable" : `Battery ${pct} percent`;
  const rangeText = range == null ? "range unavailable" : `range ${km} kilometres`;
  const clockText = clock ? `${clock}, ` : "";

  useEffect(() => {
    const reading = `${clock ?? ""}|${pct}|${km}`;
    const changed = lastReading.current !== null && lastReading.current !== reading;
    lastReading.current = reading;
    const now = performance.now();
    if (changed && motion && document.visibilityState === "visible" && navigator.userActivation?.hasBeenActive !== false && now - lastTick.current >= 650) {
      lastTick.current = now;
      tone("flip");
    }
  }, [clock, km, motion, pct]);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const g = cv.getContext("2d");
    if (!g) return;
    const bm = bitmap(clock ? [clock, `${pct}%`, `${km}KM`] : [`${pct}%`, `${km}KM`]);
    const rows = bm.length;
    const cols = bm[0].length;
    if (!state.current || state.current.cur.length !== rows) state.current = { cur: bm.map((r) => r.map(() => 0)), target: bm.map((r) => r.map((v) => (v ? 1 : 0))) };
    else state.current.target = bm.map((r) => r.map((v) => (v ? 1 : 0)));
    const st = state.current;
    const size = () => {
      const w = cv.clientWidth;
      cv.width = w;
      cv.height = Math.round((w * rows) / cols);
    };
    size();
    const draw = () => {
      const cell = cv.width / cols;
      g.clearRect(0, 0, cv.width, cv.height);
      g.fillStyle = "#0b0b0d";
      g.fillRect(0, 0, cv.width, cv.height);
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const v = st.cur[r][c]; // 0 dark side, 1 bright side, passing through a thin edge-on moment
          const x = (c + 0.5) * cell;
          const y = (r + 0.5) * cell;
          const sx = Math.max(0.08, Math.abs(Math.cos(v * Math.PI)));
          g.save();
          g.translate(x, y);
          g.scale(sx, 1);
          g.beginPath();
          g.arc(0, 0, cell * 0.4, 0, Math.PI * 2);
          g.fillStyle = v > 0.5 ? "#f2c94c" : "#26262b";
          g.fill();
          g.restore();
        }
    };

    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      let moving = false;
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const t = st.target[r][c];
          const cur = st.cur[r][c];
          if (cur === t) continue;
          // Slightly different flip speeds make each change ripple across the wall.
          const speed = 4 * dt * (0.6 + ((r * 7 + c * 3) % 5) / 5);
          st.cur[r][c] = Math.abs(t - cur) <= speed ? t : cur + Math.sign(t - cur) * speed;
          moving = true;
        }
      draw();
      if (moving) raf = requestAnimationFrame(step);
    };
    if (motion) raf = requestAnimationFrame(step);
    else {
      st.cur = st.target.map((r) => r.slice());
      draw();
    }
    const ro = new ResizeObserver(() => {
      size();
      draw();
    });
    ro.observe(cv);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [clock, km, motion, pct]);

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-3">
      <canvas ref={ref} className="w-full rounded-2xl border" role="img" aria-label={`${clockText}${batteryText}, ${rangeText}`} />
      <p className="t-footnote text-center text-text-2">{note}</p>
    </div>
  );
}
