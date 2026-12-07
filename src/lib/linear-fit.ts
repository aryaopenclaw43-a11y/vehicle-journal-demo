export type NumericPair = { x: number; y: number };

export function linearFit(points: NumericPair[]) {
  if (points.length < 3) return null;
  const xMean = points.reduce((sum, row) => sum + row.x, 0) / points.length;
  const yMean = points.reduce((sum, row) => sum + row.y, 0) / points.length;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (const { x, y } of points) {
    const a = x - xMean;
    const b = y - yMean;
    xx += a * a;
    yy += b * b;
    xy += a * b;
  }
  if (!(xx > 0) || !(yy > 0)) return null;
  const slope = xy / xx;
  return { slope, intercept: yMean - slope * xMean, correlation: Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy))) };
}
