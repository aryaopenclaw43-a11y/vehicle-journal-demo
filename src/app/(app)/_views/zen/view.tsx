"use client";

import { useEffect, useRef } from "react";

export type ZenDrive = { id: number; km: number; day: number; hour: number };

const hash = (n: number) => {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 15;
  return (x % 10000) / 10000;
};

/**
 * Zen garden (work order 8, item 103, first version): raked sand on a canvas. Every drive this month is a stone (bigger for more km), placed by the day of the month
 * across and the hour of the day down; the sand is raked in curved lines that part around each stone. Drawn once (no animation), so it is the same with motion off.
 * Not built: raking by pointer.
 */
export function ZenGarden({ drives, monthLabel }: { drives: ZenDrive[]; monthLabel: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const g = cv.getContext("2d");
    if (!g) return;
    const draw = () => {
      const W = cv.clientWidth;
      const H = Math.round(W * 0.62);
      cv.width = W;
      cv.height = H;
      g.fillStyle = "#d9cfb6";
      g.fillRect(0, 0, W, H);
      const stones = drives.map((d) => ({ x: 40 + ((d.day - 1) / 30) * (W - 80), y: 40 + (d.hour / 24) * (H - 80), r: 6 + Math.min(1, d.km / 60) * 20, id: d.id }));
      // Rake lines: horizontal waves that bend away from every stone.
      g.lineWidth = 1.2;
      for (let y = 8; y < H; y += 9) {
        g.beginPath();
        g.strokeStyle = y % 18 === 0 ? "rgba(120,105,80,0.45)" : "rgba(250,244,228,0.55)";
        for (let x = 0; x <= W; x += 4) {
          let off = Math.sin(x / 60 + y / 40) * 1.6;
          for (const s of stones) {
            const dx = x - s.x;
            const dy = y - s.y;
            const d = Math.hypot(dx, dy);
            const reach = s.r * 2.6;
            if (d < reach && d > 0.001) off += (dy / d) * (1 - d / reach) * s.r * 1.1;
          }
          if (x === 0) g.moveTo(x, y + off);
          else g.lineTo(x, y + off);
        }
        g.stroke();
      }
      for (const s of stones) {
        const sh = g.createRadialGradient(s.x - s.r * 0.3, s.y - s.r * 0.3, s.r * 0.1, s.x, s.y, s.r);
        sh.addColorStop(0, "#8a8a85");
        sh.addColorStop(1, "#3c3c3a");
        g.fillStyle = "rgba(60,50,35,0.25)";
        g.beginPath();
        g.ellipse(s.x + s.r * 0.25, s.y + s.r * 0.35, s.r * 1.05, s.r * 0.8, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = sh;
        g.beginPath();
        g.ellipse(s.x, s.y, s.r * (0.95 + hash(s.id) * 0.2), s.r * (0.8 + hash(s.id + 7) * 0.15), hash(s.id + 3) * 3, 0, Math.PI * 2);
        g.fill();
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [drives]);
  const total = drives.reduce((a, d) => a + d.km, 0);
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-2">
      <h2 className="t-serif text-3xl">Zen garden</h2>
      <canvas ref={ref} className="w-full rounded-2xl border" role="img" aria-label={`${drives.length} stones, one for each drive in ${monthLabel}`} />
      <p className="t-subhead text-text-2">
        {monthLabel}: {drives.length} {drives.length === 1 ? "stone" : "stones"}, one for each drive ({Math.round(total)} km). Across is the day of the month, down is the hour of the day; a bigger stone is a longer drive.
      </p>
    </div>
  );
}
