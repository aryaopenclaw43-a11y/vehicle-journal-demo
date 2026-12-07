"use client";

import { useEffect, useRef } from "react";

import { cn } from "@/lib/cn";

/**
 * See-through 3D car with its battery pack, drawn on a canvas with no extra libraries.
 * - The pack under the floor is filled green up to the battery percent; the rest is pale.
 * - When plugged in, a charger post and cable appear at the left rear charge port.
 * - While charging, green pulses run down the cable and a wave runs through the pack.
 * - Drag (or use the arrow keys) to turn the car; it sways slowly on its own.
 * The car shape is an original generic sedan built from the numbers below; it is not Tesla artwork.
 *
 * To preview states without the real car, run in the browser console:
 *   window.__car3d = { percent: 40, plugged: true, charging: true }   (delete window.__car3d to stop)
 */

export type Car3DProps = {
  percent: number;
  /** Charge limit in percent; drawn as a thin marker on the pack. */
  limit?: number | null;
  plugged: boolean;
  charging: boolean;
  /** Text read by screen readers, e.g. "Battery 62 percent, charging". */
  label: string;
  className?: string;
};

type Live = { percent: number; limit: number | null; plugged: boolean; charging: boolean };
type V3 = readonly [number, number, number];

// ---------- car shape (metres; x = forward, y = up, z = the car's left) ----------

const HALF_LEN = 2.35;
const STATIONS = 48;
const WHEEL_X = 1.44;
const WHEEL_R = 0.34;
const PACK = { x0: -1.3, x1: 1.3, y0: 0.19, y1: 0.33, z: 0.7 };
const PORT: V3 = [-2.02, 0.84, 0.83];
const POST = { x: -3.35, z: 1.15, w: 0.2, d: 0.13, h: 1.35 };

/** Smooth curve through points (Catmull-Rom on uneven x spacing). */
function curve(pts: readonly (readonly [number, number])[]) {
  return (x: number) => {
    let i = 0;
    while (i < pts.length - 2 && x > pts[i + 1][0]) i++;
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const h = p2[0] - p1[0];
    const t = Math.min(1, Math.max(0, (x - p1[0]) / h));
    const m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0] || 1)) * h;
    const m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0] || 1)) * h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  };
}

const topLine = curve([
  [-2.35, 0.62], [-2.3, 0.86], [-2.1, 1.0], [-1.75, 1.1], [-1.2, 1.3], [-0.6, 1.42], [-0.15, 1.445],
  [0.35, 1.4], [0.8, 1.22], [1.15, 1.02], [1.6, 0.94], [2.0, 0.84], [2.25, 0.7], [2.35, 0.55],
]);
const beltLine = curve([
  [-2.35, 0.62], [-2.3, 0.84], [-2.0, 0.97], [-1.0, 1.0], [0, 0.98], [1.0, 0.96], [1.5, 0.93], [2.0, 0.84], [2.25, 0.7], [2.35, 0.55],
]);
const floorLine = curve([
  [-2.35, 0.42], [-2.2, 0.3], [-1.9, 0.2], [1.9, 0.2], [2.2, 0.28], [2.35, 0.4],
]);
const halfWidth = (x: number) => 0.925 * (1 - Math.abs(x / 2.42) ** 6) ** 0.3;

const HALF_RING = 11; // points from the floor centre up to the roof centre
const RING = HALF_RING * 2 - 2;

/** One cross-section of the body at x, as a closed loop of RING points. */
function section(x: number): V3[] {
  const w = halfWidth(x);
  const top = topLine(x);
  const belt = Math.min(beltLine(x), top);
  const yb = Math.min(floorLine(x), belt - 0.05);
  const cab = Math.min(1, Math.max(0, (top - belt) / 0.3)); // 0 = bonnet or boot, 1 = full cabin
  const half: [number, number][] = [
    [0, yb],
    [0.6 * w, yb],
    [0.93 * w, yb + 0.03],
    [w, yb + 0.14],
    [w, (yb + belt) / 2],
    [0.985 * w, belt - 0.03],
    [0.93 * w, belt],
    [w * (0.93 - 0.15 * cab), belt + (top - belt) * 0.55],
    [w * (0.93 - 0.27 * cab), top - 0.045 * cab],
    [w * 0.45, top],
    [0, top],
  ];
  const ring: V3[] = half.map(([z, y]) => [x, y, z]);
  for (let j = HALF_RING - 2; j >= 1; j--) ring.push([x, half[j][1], -half[j][0]]);
  return ring;
}

type Mesh = { verts: Float32Array; glass: Uint8Array };

function buildBody(): Mesh {
  const verts = new Float32Array(STATIONS * RING * 3);
  const cabAt: number[] = [];
  for (let i = 0; i < STATIONS; i++) {
    const x = -HALF_LEN + (2 * HALF_LEN * i) / (STATIONS - 1);
    cabAt.push(Math.min(1, Math.max(0, (topLine(x) - Math.min(beltLine(x), topLine(x))) / 0.3)));
    section(x).forEach((p, j) => {
      verts.set(p, (i * RING + j) * 3);
    });
  }
  // Quads between the shoulder and the roof centre inside the cabin are glass.
  const glass = new Uint8Array((STATIONS - 1) * RING);
  for (let i = 0; i < STATIONS - 1; i++) {
    const inCabin = cabAt[i] > 0.6 && cabAt[i + 1] > 0.6;
    for (let j = 0; j < RING; j++) {
      const k = j < HALF_RING ? j : RING - j - 1; // mirror index on the other side
      glass[i * RING + j] = inCabin && k >= 6 && k <= 9 ? 1 : 0;
    }
  }
  return { verts, glass };
}

// ---------- small helpers ----------

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function Car3D({ percent, limit = null, plugged, charging, label, className }: Car3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef<Live>({ percent, limit, plugged, charging });

  useEffect(() => {
    live.current = { percent, limit, plugged, charging };
  }, [percent, limit, plugged, charging]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const body = buildBody();
    const proj = new Float32Array(STATIONS * RING * 3); // screen x, screen y, depth
    const facing = new Int8Array((STATIONS - 1) * RING);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    // --- colours from the theme ---
    let col = { text: "#f4f1ea", dim: "#9a968e", good: "#9cc5a1", warn: "#e3b27a", bad: "#e39a93", accent: "#d8c29d", bg: "#0c0d0f", dark: true };
    const readColours = () => {
      const cs = getComputedStyle(canvas);
      const get = (name: string, fallback: string) => {
        const raw = cs.getPropertyValue(name).trim();
        if (!raw) return fallback;
        ctx.fillStyle = fallback;
        ctx.fillStyle = raw;
        const hex = String(ctx.fillStyle);
        return hex.startsWith("#") ? hex : fallback;
      };
      const bg = get("--bg", col.bg);
      const n = Number.parseInt(bg.slice(1), 16);
      const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
      col = {
        text: get("--text", col.text),
        dim: get("--text-3", col.dim),
        good: get("--good", col.good),
        warn: get("--warn", col.warn),
        bad: get("--bad", col.bad),
        accent: get("--accent", col.accent),
        bg,
        dark: lum < 0.5,
      };
    };
    readColours();

    // --- size ---
    let W = 0;
    let H = 0;
    let dpr = 1;
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, Math.round(r.width * dpr));
      H = Math.max(1, Math.round(r.height * dpr));
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // --- view state ---
    let yaw = Math.PI + 0.62;
    let pitch = 0.24;
    let spin = 0; // leftover turning speed after a drag
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let cable = live.current.plugged ? 1 : 0; // 0 = no charger, 1 = fully drawn
    let fill = clamp(live.current.percent, 0, 100) / 100;
    let glow = live.current.charging ? 1 : 0;
    let visible = true;

    // camera values, set each frame
    let cy = 1;
    let sy = 0;
    let cp = 1;
    let sp = 0;
    let dist = 9;
    let focal = 1;
    let tx = 0;
    const ty = 0.62;
    const out: [number, number, number] = [0, 0, 0];
    const project = (x: number, y: number, z: number) => {
      const X = (x - tx) * cy + z * sy;
      const Z0 = -(x - tx) * sy + z * cy;
      const Y0 = y - ty;
      const Y = Y0 * cp + Z0 * sp;
      const Z = -Y0 * sp + Z0 * cp + dist;
      const k = focal / Z;
      out[0] = W / 2 + X * k;
      out[1] = H * 0.56 - Y * k;
      out[2] = Z;
      return out;
    };

    const poly = (pts: readonly V3[]) => {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = project(pts[i][0], pts[i][1], pts[i][2]);
        if (i === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      }
    };
    const line = (pts: readonly V3[], upTo = 1) => {
      ctx.beginPath();
      const n = Math.min(pts.length, Math.max(2, Math.round(pts.length * upTo)));
      for (let i = 0; i < n; i++) {
        const p = project(pts[i][0], pts[i][1], pts[i][2]);
        if (i === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      }
      ctx.stroke();
    };

    /** Solid box: only the faces turned to the camera are drawn, lit from above. */
    const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, colour: string, alpha: number, glowPx = 0) => {
      if (x1 - x0 < 0.001) return;
      const c: V3[] = [
        [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
        [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
      ];
      const faces: [number[], number][] = [
        [[3, 2, 6, 7], 1], // top
        [[0, 1, 2, 3], 0.55],
        [[5, 4, 7, 6], 0.55],
        [[1, 5, 6, 2], 0.7],
        [[4, 0, 3, 7], 0.7],
        [[4, 5, 1, 0], 0.3], // bottom
      ];
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      const mz = (z0 + z1) / 2;
      ctx.fillStyle = colour;
      for (const [idx, shade] of faces) {
        let fx = 0;
        let fy = 0;
        let fz = 0;
        for (const i of idx) {
          fx += c[i][0] / 4;
          fy += c[i][1] / 4;
          fz += c[i][2] / 4;
        }
        // A face is turned to the camera when its centre is nearer than a point just inside the box.
        const outer = project(fx, fy, fz)[2];
        const inner = project(fx + (mx - fx) * 0.05, fy + (my - fy) * 0.05, fz + (mz - fz) * 0.05)[2];
        if (outer >= inner) continue;
        poly(idx.map((i) => c[i]));
        ctx.globalAlpha = alpha * shade;
        if (glowPx && shade === 1) {
          ctx.shadowColor = colour;
          ctx.shadowBlur = glowPx * dpr;
        }
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
    };

    const circle3 = (cx: number, cyy: number, z: number, r: number, n = 30): V3[] => {
      const pts: V3[] = [];
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        pts.push([cx + Math.cos(a) * r, cyy + Math.sin(a) * r, z]);
      }
      return pts;
    };

    // charging cable: hangs from the post head down and up into the port
    const cablePts: V3[] = [];
    {
      const a: V3 = [POST.x + POST.w / 2, 1.02, POST.z - POST.d / 2];
      const c: V3 = [(a[0] + PORT[0]) / 2 - 0.1, -0.05, (a[2] + PORT[2]) / 2 + 0.25];
      for (let i = 0; i <= 28; i++) {
        const t = i / 28;
        const u = 1 - t;
        cablePts.push([
          u * u * a[0] + 2 * u * t * c[0] + t * t * PORT[0],
          Math.max(0.03, u * u * a[1] + 2 * u * t * c[1] + t * t * PORT[1]),
          u * u * a[2] + 2 * u * t * c[2] + t * t * PORT[2],
        ]);
      }
    }
    const outline: V3[] = [];
    for (let i = 0; i <= 40; i++) {
      const x = -HALF_LEN + (2 * HALF_LEN * i) / 40;
      outline.push([x, 0.005, halfWidth(x)]);
    }
    for (let i = 40; i >= 0; i--) {
      const x = -HALF_LEN + (2 * HALF_LEN * i) / 40;
      outline.push([x, 0.005, -halfWidth(x)]);
    }
    const floorDisc: V3[] = [];
    for (let i = 0; i <= 56; i++) {
      const a = (i / 56) * Math.PI * 2;
      floorDisc.push([Math.cos(a) * 3.9 - 0.3, 0, Math.sin(a) * 3.7]);
    }

    let frame = 0;
    let raf = 0;
    let prev = performance.now();
    let clock = 0;

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!visible || W < 4) return;
      const still = reduced.matches;
      if (!still) clock += dt;
      if (frame++ % 90 === 0) readColours();

      // targets: real data, or the console preview
      const o = (window as unknown as { __car3d?: Partial<Live> }).__car3d;
      const s = o ? { ...live.current, ...o } : live.current;
      const k = still ? 1 : 1 - Math.exp(-dt * 3);
      cable += ((s.plugged ? 1 : 0) - cable) * (still ? 1 : 1 - Math.exp(-dt * 2.2));
      fill += (clamp(s.percent, 0, 100) / 100 - fill) * k;
      glow += ((s.charging ? 1 : 0) - glow) * k;
      const cab = ease(clamp(cable, 0, 1));

      // turning
      if (!dragging) {
        yaw += spin * dt;
        spin *= Math.exp(-dt * 2.5);
      }
      const sway = still || dragging ? 0 : Math.sin(clock * 0.3) * 0.1;
      cy = Math.cos(yaw + sway);
      sy = Math.sin(yaw + sway);
      cp = Math.cos(pitch);
      sp = Math.sin(pitch);
      dist = 8.6 + 2.3 * cab;
      tx = -0.55 * cab;
      focal = 1.42 * Math.min(W, H * 1.9);

      // The pack uses a stronger green than the page's soft green so it reads as energy.
      const green = col.dark ? "#4fd67c" : "#2f9e55";
      let tone = green;
      if (!s.charging && s.percent <= 10) tone = col.bad;
      else if (!s.charging && s.percent <= 20) tone = col.warn;
      const px = dpr;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      // ---- floor and shadow ----
      poly(floorDisc);
      const c0 = project(-0.3, 0, 0);
      const g = ctx.createRadialGradient(c0[0], c0[1], 0, c0[0], c0[1], Math.min(W * 0.5, H * 0.52));
      const tint = glow > 0.02 ? green : col.text;
      g.addColorStop(0, `${tint}${col.dark ? "1c" : "14"}`);
      g.addColorStop(1, `${tint}00`);
      ctx.fillStyle = g;
      ctx.fill();
      poly(outline);
      ctx.fillStyle = "#000000";
      ctx.globalAlpha = col.dark ? 0.5 : 0.16;
      ctx.shadowColor = "#000000";
      ctx.shadowBlur = 22 * px;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;

      // ---- battery pack ----
      const split = PACK.x0 + (PACK.x1 - PACK.x0) * fill;
      const pulse = still ? 0.5 : 0.5 + 0.5 * Math.sin(clock * 3.2);
      const empty = () => box(split, PACK.x1, PACK.y0, PACK.y1, -PACK.z, PACK.z, col.dark ? col.text : "#ffffff", col.dark ? 0.82 : 0.95);
      const full = () => box(PACK.x0, split, PACK.y0, PACK.y1, -PACK.z, PACK.z, tone, 0.96, 14 + 16 * glow * pulse);
      // draw the half that is further from the camera first
      const dFull = project((PACK.x0 + split) / 2, PACK.y0, 0)[2];
      const dEmpty = project((split + PACK.x1) / 2, PACK.y0, 0)[2];
      if (dFull > dEmpty) {
        full();
        empty();
      } else {
        empty();
        full();
      }
      // module lines on the top of the pack
      ctx.strokeStyle = col.bg;
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = 1.2 * px;
      for (let i = 1; i < 8; i++) {
        const x = PACK.x0 + ((PACK.x1 - PACK.x0) * i) / 8;
        line([[x, PACK.y1, -PACK.z], [x, PACK.y1, PACK.z]]);
      }
      line([[PACK.x0, PACK.y1, 0], [PACK.x1, PACK.y1, 0]]);
      ctx.globalAlpha = 1;
      // energy wave running from the port end to the fill line while charging
      if (glow > 0.02 && fill > 0.02) {
        const len = split - PACK.x0;
        const yTop = PACK.y1 + 0.004;
        for (let n = 0; n < 2; n++) {
          const u = still ? 0.5 : (clock * 0.45 + n * 0.5) % 1;
          const x = PACK.x0 + len * u;
          const half = Math.min(0.16, len / 2);
          poly([[x - half, yTop, -PACK.z], [x + half, yTop, -PACK.z], [x + half, yTop, PACK.z], [x - half, yTop, PACK.z]]);
          ctx.fillStyle = "#ffffff";
          ctx.globalAlpha = 0.34 * glow * Math.sin(u * Math.PI);
          ctx.fill();
        }
        ctx.globalAlpha = (0.45 + 0.55 * pulse) * glow;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.2 * px;
        ctx.shadowColor = tone;
        ctx.shadowBlur = 14 * px;
        line([[split, yTop, -PACK.z], [split, yTop, PACK.z]]);
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }
      // charge limit marker
      if (s.limit != null && s.limit > 0 && s.limit < 100) {
        const x = PACK.x0 + ((PACK.x1 - PACK.x0) * s.limit) / 100;
        ctx.strokeStyle = col.accent;
        ctx.lineWidth = 2 * px;
        line([[x, PACK.y1 + 0.006, -PACK.z - 0.05], [x, PACK.y1 + 0.006, PACK.z + 0.05]]);
      }

      // ---- wheels ----
      for (const wx of [-WHEEL_X, WHEEL_X]) {
        for (const side of [-1, 1]) {
          const zo = side * 0.86;
          const zi = side * 0.63;
          const outerNear = project(wx, WHEEL_R, zo)[2] < project(wx, WHEEL_R, zi)[2];
          ctx.strokeStyle = col.text;
          ctx.lineWidth = 1 * px;
          ctx.globalAlpha = 0.16;
          line(circle3(wx, WHEEL_R, zi, WHEEL_R));
          poly(circle3(wx, WHEEL_R, zo, WHEEL_R));
          ctx.fillStyle = col.dark ? "#000000" : col.text;
          const tyre = col.dark ? 0.55 : 0.2;
          ctx.globalAlpha = outerNear ? tyre : 0.12;
          ctx.fill();
          ctx.globalAlpha = outerNear ? 0.6 : 0.2;
          ctx.lineWidth = 1.4 * px;
          ctx.stroke();
          ctx.globalAlpha = outerNear ? 0.42 : 0.14;
          ctx.lineWidth = 1 * px;
          line(circle3(wx, WHEEL_R, zo, WHEEL_R * 0.66));
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 + 0.3;
            line([
              [wx + Math.cos(a) * 0.05, WHEEL_R + Math.sin(a) * 0.05, zo],
              [wx + Math.cos(a) * WHEEL_R * 0.66, WHEEL_R + Math.sin(a) * WHEEL_R * 0.66, zo],
            ]);
          }
        }
      }
      ctx.globalAlpha = 1;

      // ---- body shell ----
      const v = body.verts;
      for (let i = 0, n = STATIONS * RING; i < n; i++) {
        const p = project(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]);
        proj[i * 3] = p[0];
        proj[i * 3 + 1] = p[1];
        proj[i * 3 + 2] = p[2];
      }
      const at = (i: number, j: number) => (i * RING + (j % RING)) * 3;
      ctx.fillStyle = col.text;
      ctx.globalCompositeOperation = col.dark ? "lighter" : "source-over";
      for (let i = 0; i < STATIONS - 1; i++) {
        for (let j = 0; j < RING; j++) {
          const a = at(i, j);
          const b = at(i + 1, j);
          const c = at(i + 1, j + 1);
          const d = at(i, j + 1);
          // signed area on screen tells which way the quad faces
          const area = (proj[c] - proj[a]) * (proj[d + 1] - proj[b + 1]) - (proj[c + 1] - proj[a + 1]) * (proj[d] - proj[b]);
          const front = area > 0;
          facing[i * RING + j] = front ? 1 : -1;
          // quads seen edge-on catch more light, like the rim of a glass
          const span = Math.abs(proj[c] - proj[a]) + Math.abs(proj[c + 1] - proj[a + 1]) + Math.abs(proj[d] - proj[b]) + Math.abs(proj[d + 1] - proj[b + 1]);
          const edgeOn = 1 - clamp((Math.abs(area) / (span * span + 1)) * 9, 0, 1);
          const isGlass = body.glass[i * RING + j] === 1;
          let alpha = front ? 0.028 + 0.16 * edgeOn * edgeOn : 0.01 + 0.05 * edgeOn * edgeOn;
          if (isGlass) alpha *= 0.45;
          if (!col.dark) alpha *= 0.8;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.moveTo(proj[a], proj[a + 1]);
          ctx.lineTo(proj[b], proj[b + 1]);
          ctx.lineTo(proj[c], proj[c + 1]);
          ctx.lineTo(proj[d], proj[d + 1]);
          ctx.fill();
        }
      }
      // outline: edges where a front-facing quad meets a back-facing one
      ctx.strokeStyle = col.text;
      ctx.lineWidth = 1.5 * px;
      ctx.globalAlpha = col.dark ? 0.8 : 0.7;
      ctx.beginPath();
      for (let i = 0; i < STATIONS - 1; i++) {
        for (let j = 0; j < RING; j++) {
          const f = facing[i * RING + j];
          if (f !== facing[i * RING + ((j + RING - 1) % RING)]) {
            const a = at(i, j);
            const b = at(i + 1, j);
            ctx.moveTo(proj[a], proj[a + 1]);
            ctx.lineTo(proj[b], proj[b + 1]);
          }
          if (i > 0 && f !== facing[(i - 1) * RING + j]) {
            const a = at(i, j);
            const d = at(i, j + 1);
            ctx.moveTo(proj[a], proj[a + 1]);
            ctx.lineTo(proj[d], proj[d + 1]);
          }
        }
      }
      ctx.stroke();
      // character lines: shoulder, roof edge and sill on both sides
      ctx.lineWidth = 1 * px;
      for (const j of [3, 6, 8, RING - 3, RING - 6, RING - 8]) {
        const strong = j === 6 || j === RING - 6 || j === 8 || j === RING - 8;
        ctx.beginPath();
        for (let i = 0; i < STATIONS; i++) {
          const a = at(i, j);
          if (i === 0) ctx.moveTo(proj[a], proj[a + 1]);
          else ctx.lineTo(proj[a], proj[a + 1]);
        }
        ctx.globalAlpha = strong ? 0.34 : 0.18;
        ctx.stroke();
      }
      // the nose and tail faces
      for (const i of [0, STATIONS - 1]) {
        ctx.beginPath();
        for (let j = 0; j <= RING; j++) {
          const a = at(i, j);
          if (j === 0) ctx.moveTo(proj[a], proj[a + 1]);
          else ctx.lineTo(proj[a], proj[a + 1]);
        }
        ctx.globalAlpha = 0.07;
        ctx.fill();
        ctx.globalAlpha = 0.4;
        ctx.stroke();
      }
      // pillars: front and rear edges of the glass, plus the middle post
      ctx.globalAlpha = 0.3;
      const step = (2 * HALF_LEN) / (STATIONS - 1);
      for (let i = 1; i < STATIONS - 1; i++) {
        const here = body.glass[i * RING + 6];
        const before = body.glass[(i - 1) * RING + 6];
        const middle = here === 1 && before === 1 && Math.abs(v[i * RING * 3] + 0.15) < step / 2;
        if (here !== before || middle) {
          for (const side of [0, 1]) {
            ctx.beginPath();
            for (let m = 6; m <= 10; m++) {
              const a = at(i, side ? RING - m : m);
              if (m === 6) ctx.moveTo(proj[a], proj[a + 1]);
              else ctx.lineTo(proj[a], proj[a + 1]);
            }
            ctx.stroke();
          }
        }
      }
      // lamps: two light strokes at the nose and a bar across the tail
      ctx.lineWidth = 2 * px;
      ctx.globalAlpha = 0.85;
      for (const side of [1, -1]) {
        line([[2.26, 0.7, side * 0.3], [2.16, 0.74, side * 0.62], [2.02, 0.78, side * 0.78]]);
      }
      ctx.strokeStyle = col.bad;
      const tail: V3[] = [];
      for (let i = 0; i <= 8; i++) {
        const z = -0.74 + (1.48 * i) / 8;
        tail.push([-2.31 + 0.1 * (Math.abs(z) / 0.74) ** 3, 0.88, z]);
      }
      line(tail);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;

      // ---- charger post and cable ----
      if (cab > 0.01) {
        const rise = POST.h * cab;
        const postColour = col.dark ? col.text : col.dim;
        box(POST.x - POST.w / 2, POST.x + POST.w / 2, 0, rise, POST.z - POST.d / 2, POST.z + POST.d / 2, postColour, 0.5 * cab);
        box(POST.x - POST.w / 2 - 0.02, POST.x + POST.w / 2 + 0.02, rise * 0.62, rise, POST.z - POST.d / 2 - 0.02, POST.z + POST.d / 2 + 0.02, postColour, 0.85 * cab);
        // status light on the post
        const lamp = project(POST.x + POST.w / 2 + 0.025, rise * 0.86, POST.z);
        ctx.beginPath();
        ctx.arc(lamp[0], lamp[1], Math.max(2, (focal / lamp[2]) * 0.035), 0, Math.PI * 2);
        ctx.fillStyle = glow > 0.5 ? green : col.dim;
        ctx.globalAlpha = cab * (glow > 0.5 ? 0.6 + 0.4 * pulse : 0.9);
        ctx.fill();

        const drawn = clamp((cable - 0.35) / 0.65, 0, 1);
        if (drawn > 0) {
          ctx.strokeStyle = col.dark ? "#000000" : "#ffffff";
          ctx.globalAlpha = 0.5;
          ctx.lineWidth = 5 * px;
          line(cablePts, drawn);
          ctx.strokeStyle = glow > 0.02 ? green : col.dim;
          ctx.globalAlpha = 0.55 + 0.4 * glow;
          ctx.lineWidth = 2.6 * px;
          if (glow > 0.02) {
            ctx.shadowColor = green;
            ctx.shadowBlur = 10 * px * glow;
          }
          line(cablePts, drawn);
          ctx.shadowBlur = 0;
        }
        if (drawn > 0.98) {
          // pulses of charge running down the cable into the car
          if (glow > 0.02 && !still) {
            const count = 4;
            for (let n = 0; n < count; n++) {
              const u = (clock * 0.55 + n / count) % 1;
              const f = u * (cablePts.length - 1);
              const i = Math.floor(f);
              const a = cablePts[i];
              const b = cablePts[Math.min(cablePts.length - 1, i + 1)];
              const t = f - i;
              const p = project(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
              ctx.beginPath();
              ctx.arc(p[0], p[1], 3.4 * px, 0, Math.PI * 2);
              ctx.fillStyle = "#ffffff";
              ctx.shadowColor = green;
              ctx.shadowBlur = 16 * px;
              ctx.globalAlpha = glow * Math.sqrt(Math.sin(u * Math.PI));
              ctx.fill();
            }
            ctx.shadowBlur = 0;
          }
          // the port itself
          const p = project(PORT[0], PORT[1], PORT[2]);
          const portColour = glow > 0.02 ? green : col.text;
          ctx.beginPath();
          ctx.arc(p[0], p[1], (4 + 2.5 * glow * pulse) * px, 0, Math.PI * 2);
          ctx.fillStyle = portColour;
          ctx.shadowColor = portColour;
          ctx.shadowBlur = (8 + 14 * glow * pulse) * px;
          ctx.globalAlpha = 0.95;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
        ctx.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(draw);

    // --- turning with mouse, finger or keys ---
    const down = (e: PointerEvent) => {
      dragging = true;
      spin = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      yaw -= dx * 0.008;
      pitch = clamp(pitch + dy * 0.004, 0.06, 0.75);
      spin = spin * 0.6 - dx * 0.19;
    };
    const up = () => {
      dragging = false;
      spin = clamp(spin, -4, 4);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") yaw += 0.15;
      else if (e.key === "ArrowRight") yaw -= 0.15;
      else if (e.key === "ArrowUp") pitch = clamp(pitch + 0.06, 0.06, 0.75);
      else if (e.key === "ArrowDown") pitch = clamp(pitch - 0.06, 0.06, 0.75);
      else return;
      e.preventDefault();
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("keydown", key);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    io.observe(canvas);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("keydown", key);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={`${label}. Drag or use the arrow keys to turn the car.`}
      tabIndex={0}
      className={cn(
        "block aspect-[16/9] min-h-[220px] w-full cursor-grab touch-pan-y select-none rounded-[20px] outline-none focus-visible:ring-2 focus-visible:ring-champagne active:cursor-grabbing",
        className,
      )}
    />
  );
}
