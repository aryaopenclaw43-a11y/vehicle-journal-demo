const palette = ["#ffd08a", "#94e2f5", "#a3dda8", "#ffacad", "#d1b9fa", "#efe889"];

export type RouteMark = { color: string; points: string };

export function routeColor(id: number) {
  return palette[id % palette.length];
}

export function routeMark(id: number, cells: [number, number][]): RouteMark {
  const step = Math.max(1, Math.ceil(cells.length / 64));
  let [left, bottom] = cells[0] ?? [0, 0];
  let right = left, top = bottom;
  for (const [x, y] of cells) {
    left = Math.min(left, x);
    bottom = Math.min(bottom, y);
    right = Math.max(right, x);
    top = Math.max(top, y);
  }
  const width = right - left, height = top - bottom;
  const scale = 64 / Math.max(width, height, 1);
  const points = cells.filter((_, i) => i % step === 0 || i === cells.length - 1)
    .map(([x, y]) => `${(36 + (x - left - width / 2) * scale).toFixed(1)},${(36 - (y - bottom - height / 2) * scale).toFixed(1)}`).join(" ");
  return { color: routeColor(id), points };
}
