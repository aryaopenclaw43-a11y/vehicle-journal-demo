import "server-only";


import { read } from "./db";
import { carId } from "./live";

type XY = [number, number];
type Seed = { name: string; kind: string; center: XY };
export type GlassPane = Seed & { polygon: XY[]; arrivals: number };

const WIDTH = 720;
const HEIGHT = 600;
const ZOOM = 12;
// City framing for the artwork. It is a rectangular frame, not an administrative boundary.
const [WEST, SOUTH, EAST, NORTH] = [-0.018, -0.014, 0.042, 0.036];
const mercX = (lon: number) => ((lon + 180) / 360) * 2 ** ZOOM;
const mercY = (lat: number) => ((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2) * 2 ** ZOOM;
const LEFT = mercX(WEST), RIGHT = mercX(EAST), TOP = mercY(NORTH), BOTTOM = mercY(SOUTH);
const project = (x: number, y: number): XY => [(x - LEFT) * WIDTH / (RIGHT - LEFT), (y - TOP) * HEIGHT / (BOTTOM - TOP)];

function neighbourhoods(): Seed[] {
  return [
    { name: "Demo Harbour", kind: "neighbourhood", center: project(mercX(0.006), mercY(0.006)) },
    { name: "Sample Market", kind: "neighbourhood", center: project(mercX(0.015), mercY(0.012)) },
    { name: "Model Park", kind: "neighbourhood", center: project(mercX(-0.005), mercY(0.024)) },
  ];
}

function clip(polygon: XY[], center: XY, other: XY) {
  const [dx, dy] = [other[0] - center[0], other[1] - center[1]];
  const [mx, my] = [(center[0] + other[0]) / 2, (center[1] + other[1]) / 2];
  const side = ([x, y]: XY) => (x - mx) * dx + (y - my) * dy;
  const result: XY[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const u = side(a), v = side(b);
    if (u <= 0) result.push(a);
    if ((u <= 0) !== (v <= 0)) {
      const f = u / (u - v);
      result.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    }
  }
  return result;
}

let cached: { until: number; panes: Omit<GlassPane, "arrivals">[] } | undefined;

export async function getGlassPanes(): Promise<GlassPane[]> {
  if (!cached || Date.now() >= cached.until) {
    const seeds = neighbourhoods();
    const panes = seeds.map((seed) => {
      let polygon: XY[] = [[0, 0], [WIDTH, 0], [WIDTH, HEIGHT], [0, HEIGHT]];
      for (const other of seeds) if (seed !== other) polygon = clip(polygon, seed.center, other.center);
      return { ...seed, polygon };
    });
    cached = { until: Date.now() + 60_000, panes };
  }
  if (!cached.panes.length) return [];
  const panes = cached.panes.map((pane) => ({ ...pane, arrivals: 0 }));
  const arrivals = await read<{ lon: number; lat: number; visits: number }>(`
    select p.longitude::float as lon, p.latitude::float as lat, count(*)::int as visits
    from drives d join positions p on p.id = d.end_position_id
    where d.car_id = $1 and d.end_date is not null
      and p.longitude between $2 and $3 and p.latitude between $4 and $5
    group by p.longitude, p.latitude`, [carId, WEST, EAST, SOUTH, NORTH]);
  for (const { lon, lat, visits } of arrivals) {
    const [x, y] = project(mercX(lon), mercY(lat));
    const distance = ({ center }: GlassPane) => Math.hypot(center[0] - x, center[1] - y);
    const pane = panes.reduce((nearest, next) => distance(next) < distance(nearest) ? next : nearest);
    pane.arrivals += visits;
  }
  return panes;
}
