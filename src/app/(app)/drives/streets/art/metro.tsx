"use client";

import Link from "next/link";
import { type PointerEvent, useEffect, useRef, useState } from "react";

import { useDiscreet } from "@/lib/motion-pref";
import { routeColor } from "@/lib/route-signature";
import type { AtlasRoute } from "./atlas";

type Point = [number, number];
const W = 480;
const H = 300;
const key = ([x, y]: Point) => `${x}:${y}`;

function stationPosition(x: number, y: number): Point {
  return [Math.min(W - 14, Math.max(14, x)), Math.min(H - 14, Math.max(14, y))];
}

export function MetroAtlas({ routes }: { routes: AtlasRoute[] }) {
  const discreet = useDiscreet();
  const [offsets, setOffsets] = useState<Record<string, Point>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const drag = useRef<string | null>(null);
  const layoutKey = `journal.metro.${routes.map(({ id }) => id).sort((a, b) => a - b).join("-")}`;
  useEffect(() => {
    if (discreet) return;
    try {
      const raw = JSON.parse(localStorage.getItem(layoutKey) ?? "{}");
      const stored: Record<string, Point> = {};
      for (const [id, point] of Object.entries(raw)) {
        if (Array.isArray(point) && point.length === 2 && point.every((value) => typeof value === "number" && Number.isFinite(value))) {
          stored[id] = stationPosition(point[0], point[1]);
        }
      }
      setOffsets(stored);
    } catch {
      setOffsets({});
    }
  }, [discreet, layoutKey]);
  if (discreet) return <p>Route details are hidden in Privacy and Demo.</p>;
  if (!routes.length) return <p>Not enough matching routes for this period.</p>;

  const all = routes.flatMap((route) => route.points);
  const minX = Math.min(...all.map(([x]) => x));
  const minY = Math.min(...all.map(([, y]) => y));
  const dx = Math.max(...all.map(([x]) => x)) - minX;
  const dy = Math.max(...all.map(([, y]) => y)) - minY;
  const scale = Math.min((W - 44) / Math.max(1, dx), (H - 44) / Math.max(1, dy));
  const plot = ([x, y]: Point): Point => [
    (W - dx * scale) / 2 + (x - minX) * scale,
    (H + dy * scale) / 2 - (y - minY) * scale,
  ];
  const stations = new Map<string, { point: Point; routes: number[] }>();
  const segments = new Map<string, { a: Point; b: Point; routes: number[] }>();
  routes.forEach((route, index) => {
    for (const point of [route.points[0], route.points[route.points.length - 1]]) {
      const id = key(point);
      const station = stations.get(id) ?? { point, routes: [] };
      if (!station.routes.includes(index)) station.routes.push(index);
      stations.set(id, station);
    }
    for (let i = 1; i < route.points.length; i++) {
      const original = route.points[i - 1];
      const next = route.points[i];
      const [a, b] = key(original) < key(next) ? [original, next] : [next, original];
      if (key(a) === key(b)) continue;
      const id = `${key(a)}-${key(b)}`;
      const segment = segments.get(id) ?? { a, b, routes: [] };
      if (!segment.routes.includes(index)) segment.routes.push(index);
      segments.set(id, segment);
    }
  });
  const position = (point: Point) => offsets[key(point)] ?? plot(point);
  const closestStation = (point: Point) =>
    [...stations].find(([, row]) => {
      const [x, y] = position(row.point);
      return Math.hypot(point[0] - x, point[1] - y) <= 14;
    })?.[0];
  const coordinates = (event: PointerEvent<SVGSVGElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return [(event.clientX - bounds.left) * W / bounds.width, (event.clientY - bounds.top) * H / bounds.height];
  };
  const selectedStation = selected ? stations.get(selected) : undefined;
  const saveLayout = (layout: Record<string, Point>) => {
    setOffsets(layout);
    try { localStorage.setItem(layoutKey, JSON.stringify(layout)); } catch { /* Positions remain available in this view. */ }
  };

  return (
    <div data-private className="grid min-w-0 gap-3">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Metro diagram of repeated routes" className="w-full touch-none rounded-xl border bg-[#151e2c]"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const station = closestStation(coordinates(event));
          if (!station) return;
          drag.current = station;
          setSelected(station);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const id = drag.current;
          if (!id) return;
          const [x, y] = coordinates(event);
          setOffsets((current) => ({ ...current, [id]: stationPosition(x, y) }));
        }}
        onLostPointerCapture={() => { if (drag.current) saveLayout(offsets); drag.current = null; }}>
        {[...segments].map(([id, segment]) => {
          const [x, y] = position(segment.a);
          const [nx, ny] = position(segment.b);
          const length = Math.hypot(nx - x, ny - y);
          if (!length) return null;
          return <g key={id}>{segment.routes.map((route, lane) => {
            const shift = (lane - (segment.routes.length - 1) / 2) * 3.2;
            const px = -(ny - y) * shift / length;
            const py = (nx - x) * shift / length;
            const diagonal = Math.min(Math.abs(nx - x), Math.abs(ny - y));
            const bx = x + Math.sign(nx - x) * diagonal;
            const by = y + Math.sign(ny - y) * diagonal;
            return <path key={route} d={`M${x + px} ${y + py}L${bx + px} ${by + py}L${nx + px} ${ny + py}`} stroke={routeColor(routes[route].id)}
              fill="none" strokeWidth="2.6" strokeLinecap="round" opacity={!selectedStation || selectedStation.routes.includes(route) ? 1 : 0.28} />;
          })}</g>;
        })}
        {[...stations].map(([id, station], i) => {
          const [x, y] = position(station.point);
          return <g key={id}>
            <circle cx={x} cy={y} r="8" fill={selected === id ? "#fff" : "#151e2c"} stroke="white" strokeWidth="1.5" />
            <text x={x} y={y + 3} textAnchor="middle" fontSize="8" fontWeight="bold" fill={selected === id ? "#151e2c" : "#fff"}>{i + 1}</text>
          </g>;
        })}
      </svg>
      <p className="text-sm text-text-2">Drag a numbered station to rearrange the drawing. Identical recorded track segments are shown as parallel lines.</p>
      <ul className="flex flex-wrap gap-2 print:hidden" aria-label="Metro stations">
        {[...stations].map(([id, station], i) => (
          <li key={id}><button type="button" aria-pressed={selected === id} className="min-h-11 rounded-xl border px-3 text-sm aria-pressed:underline"
            onClick={() => setSelected(id)} aria-label={`Station ${i + 1}, ${station.routes.length} routes`}>{i + 1}</button></li>
        ))}
      </ul>
      {selected && selectedStation && (
        <fieldset className="flex min-w-0 flex-wrap gap-2 print:hidden" aria-label="Move selected station">
          {([["Left", -8, 0], ["Up", 0, -8], ["Down", 0, 8], ["Right", 8, 0]] as const).map(([label, dx, dy]) => (
            <button key={label} type="button" className="min-h-11 rounded-xl border px-3 text-sm" onClick={() => {
              const [x, y] = position(selectedStation.point);
              saveLayout({ ...offsets, [selected]: stationPosition(x + dx, y + dy) });
            }}>{label}</button>
          ))}
          <button type="button" className="min-h-11 rounded-xl border px-3 text-sm" onClick={() => { saveLayout({}); setSelected(null); }}>Reset stations</button>
        </fieldset>
      )}
      <ul aria-label="Metro routes" className="grid gap-1">
        {routes.map((route, i) => <li key={route.id}>
          <Link href={`/drives/routes/${route.id}`} className="flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm [overflow-wrap:anywhere]">
            <span aria-hidden="true" className="h-1 w-5 shrink-0 rounded" style={{ backgroundColor: routeColor(route.id) }} />
            {i + 1}. {route.name} · {route.runs} runs
          </Link>
        </li>)}
      </ul>
      <button type="button" className="min-h-11 justify-self-start rounded-xl border px-3 text-sm print:hidden" onClick={() => window.print()}>Print metro map</button>
    </div>
  );
}
