import { closeSync, existsSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { join } from "node:path";

import { type Settings, sStr } from "@/server/journal-data";

// Map data downloaded once by scripts/fetch-maps.mjs into demo/maps, mounted read-only at /maps.
// The demo uses a tile-free map. These readers retain the original map route interfaces.
// Each set is one packed file of tiles plus an index of [tile id, offset, length] triples.
const DIR = "/demo-map-tiles";

export type MapTiles = "none" | "osm" | "local" | "satellite";
export type TileSet = "roads" | "sat";
type Meta = { minzoom: number; maxzoom: number; bounds?: [number, number, number, number]; gzip?: boolean };
type Open = { fd: number; idx: Float64Array; meta: Meta; mtime: number };

const SETS: TileSet[] = ["roads", "sat"];
const open = new Map<TileSet, Open | null>();
let checked = 0;

const mtimeOf = (set: TileSet) => {
  try {
    return statSync(join(DIR, `${set}.idx`)).mtimeMs;
  } catch {
    return 0;
  }
};

function load(set: TileSet): Open | null {
  // Look again at most every 30 seconds, so a fresh download is picked up without a restart.
  if (Date.now() - checked > 30_000) {
    checked = Date.now();
    for (const k of SETS) {
      if (!open.has(k)) continue;
      const o = open.get(k);
      if (mtimeOf(k) !== (o?.mtime ?? 0)) {
        if (o) closeSync(o.fd);
        open.delete(k);
      }
    }
  }
  if (open.has(set)) return open.get(set) ?? null;
  let o: Open | null = null;
  try {
    const raw = readFileSync(join(DIR, `${set}.idx`));
    const idx = new Float64Array(raw.length / 8);
    for (let i = 0; i < idx.length; i++) idx[i] = raw.readDoubleLE(i * 8);
    const meta = JSON.parse(readFileSync(join(DIR, `${set}.json`), "utf8")) as Meta;
    o = { fd: openSync(join(DIR, `${set}.bin`), "r"), idx, meta, mtime: mtimeOf(set) };
  } catch {
    o = null;
  }
  open.set(set, o);
  return o;
}

/** Position of a tile along the Hilbert curve used by the packed files. */
function tileId(z: number, tx: number, ty: number) {
  let x = tx;
  let y = ty;
  let d = 0;
  for (let s = 2 ** z / 2; s >= 1; s /= 2) {
    const rx = x >= s ? 1 : 0;
    const ry = y >= s ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    x %= s;
    y %= s;
    if (ry === 0) {
      if (rx === 1) {
        x = s - 1 - x;
        y = s - 1 - y;
      }
      [x, y] = [y, x];
    }
  }
  return (4 ** z - 1) / 3 + d;
}

export function readTile(set: TileSet, z: number, x: number, y: number): { data: Buffer; gzip: boolean } | null {
  const o = load(set);
  if (!o || z < 0 || z > o.meta.maxzoom || x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z) return null;
  const id = tileId(z, x, y);
  let lo = 0;
  let hi = o.idx.length / 3 - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    const v = o.idx[m * 3];
    if (v === id) {
      const len = o.idx[m * 3 + 2];
      const data = Buffer.allocUnsafe(len);
      readSync(o.fd, data, 0, len, o.idx[m * 3 + 1]);
      return { data, gzip: o.meta.gzip === true };
    }
    if (v < id) lo = m + 1;
    else hi = m - 1;
  }
  return null;
}

export type MapInfo = { roads: { maxzoom: number } | null; sat: { minzoom: number; maxzoom: number; bounds: [number, number, number, number] } | null };

export function mapInfo(): MapInfo {
  const r = load("roads");
  const s = load("sat");
  return {
    roads: r ? { maxzoom: r.meta.maxzoom } : null,
    sat: s?.meta.bounds ? { minzoom: s.meta.minzoom, maxzoom: s.meta.maxzoom, bounds: s.meta.bounds } : null,
  };
}

const FACES = new Set(["Noto Sans Regular", "Noto Sans Medium"]);
export function readGlyphs(face: string, range: string): Buffer | null {
  if (!FACES.has(face) || !/^\d{1,5}-\d{1,5}$/.test(range)) return null;
  const p = join(DIR, "fonts", face, `${range}.pbf`);
  return existsSync(p) ? readFileSync(p) : null;
}

/**
 * Which map background to draw. The choice in Settings wins. With no choice made, the maps stored on this PC
 * are used when they are there: aerial photos first, then streets, then the plain background.
 */
export function pickTiles(_settings: Settings): MapTiles {
  return "none";
}
