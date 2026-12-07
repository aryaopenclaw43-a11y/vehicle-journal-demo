"use client";

import { FirstSceneFrame } from "./first-scene-frame";
"use no memo";

// R3F mutates three.js objects by reference, which the React Compiler cannot model: this file opts out of it (work order 9).

import { useEffect, useMemo, useRef } from "react";

import { threeDpr } from "@/lib/three-pref";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, useGLTF } from "@react-three/drei";
import { BufferAttribute, CanvasTexture, Color, DoubleSide, MathUtils, MeshBasicMaterial, Raycaster, SRGBColorSpace, Vector2, Vector3, type Group, type Mesh, type MeshStandardMaterial, type Object3D, type PerspectiveCamera } from "three";

import { FrameRate } from "./frame-rate";

/**
 * The Cabin stage (work order 9, D1). You sit in a fixed seat: look around with the mouse (drag, or the arrow keys), zoom with the wheel, lean toward the centre screen,
 * change seat. The page gives it the real state: the colour of the ambient strip, the hour of the day for the glass, and the lines drawn on the screen and the cluster.
 * It knows nothing about the page's meaning of an object: a click reports the node's id and the page opens its drawer.
 */
export type CabinScreen = { big: string; line1: string; line2: string; line3?: string };
export type CabinProps = {
  url: string;
  hovered: string | null;
  selected: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  seat: { id: string; tick: number };
  lean: boolean;
  motion: boolean;
  daylight: number; // 0 night .. 1 day
  weather?: "clear" | "cloud" | "rain" | "snow"; // the daily forecast, chooses the sky plate
  parked?: boolean; // parked: the glass shows a garage instead of the sky
  ambient: { color: string; pulse: boolean };
  screen: CabinScreen;
  cluster: string;
  paused: boolean;
};

const CHAMPAGNE = new Color("#d9bf8c");
const pickId = (o: Object3D | null): string | null => {
  for (let n: Object3D | null = o; n; n = n.parent) if (n.name.startsWith("obj_")) return n.name;
  return null;
};

function skyTexture(day: number) {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 256;
  const g = c.getContext("2d")!;
  const mix = (a: [number, number, number], b: [number, number, number]) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * day)).join(",")})`;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, mix([4, 7, 16], [96, 150, 214]));
  grad.addColorStop(0.46, mix([20, 30, 52], [196, 220, 240]));
  grad.addColorStop(0.5, mix([30, 36, 52], [200, 214, 226]));
  grad.addColorStop(0.52, mix([12, 14, 18], [70, 74, 70])); // the ground, just below the horizon
  grad.addColorStop(1, mix([6, 7, 9], [40, 42, 40]));
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const t = new CanvasTexture(c);
  t.flipY = false; // glTF UVs start at the top-left (the sphere comes from a glTF file)
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** The glass while parked: the inside of a garage (an illustration drawn here, not a photograph): panelled walls, a roll-up door ahead, a ceiling strip light, a concrete floor. */
function garageTexture(W: number) {
  const H = W / 2;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const wall = g.createLinearGradient(0, 0, 0, H / 2);
  wall.addColorStop(0, "#15161a");
  wall.addColorStop(0.35, "#2a2926");
  wall.addColorStop(1, "#3a3732");
  g.fillStyle = wall;
  g.fillRect(0, 0, W, H / 2);
  const floor = g.createLinearGradient(0, H / 2, 0, H);
  floor.addColorStop(0, "#2c2b2a");
  floor.addColorStop(1, "#111113");
  g.fillStyle = floor;
  g.fillRect(0, H / 2, W, H / 2);
  // Wall panel seams.
  g.strokeStyle = "rgba(0,0,0,0.35)";
  g.lineWidth = Math.max(1, W / 1024);
  for (let x = 0; x < W; x += W / 16) {
    g.beginPath();
    g.moveTo(x, H * 0.04);
    g.lineTo(x, H / 2);
    g.stroke();
  }
  // The roll-up door, ahead (a quarter across the picture): horizontal ridges and a faint light line under it.
  const dx = W * 0.5 - W * 0.09;
  const dw = W * 0.18;
  g.fillStyle = "#3d3b37";
  g.fillRect(dx, H * 0.12, dw, H * 0.38);
  g.strokeStyle = "rgba(0,0,0,0.5)";
  for (let y = H * 0.12; y < H * 0.5; y += H * 0.038) {
    g.beginPath();
    g.moveTo(dx, y);
    g.lineTo(dx + dw, y);
    g.stroke();
  }
  g.fillStyle = "rgba(230,200,150,0.3)";
  g.fillRect(dx, H * 0.495, dw, H * 0.006);
  // Ceiling strip lights, a warm glow and a pool of light on the floor beneath.
  for (let i = 0; i < 4; i++) {
    const lx = W * (0.12 + i * 0.25);
    const glow = g.createRadialGradient(lx, H * 0.05, 2, lx, H * 0.05, W * 0.09);
    glow.addColorStop(0, "rgba(255,226,180,0.95)");
    glow.addColorStop(0.2, "rgba(255,210,150,0.35)");
    glow.addColorStop(1, "rgba(255,200,140,0)");
    g.fillStyle = glow;
    g.fillRect(lx - W * 0.1, 0, W * 0.2, H * 0.3);
    const pool = g.createRadialGradient(lx, H * 0.72, 2, lx, H * 0.72, W * 0.1);
    pool.addColorStop(0, "rgba(255,214,160,0.16)");
    pool.addColorStop(1, "rgba(255,214,160,0)");
    g.fillStyle = pool;
    g.fillRect(lx - W * 0.11, H * 0.5, W * 0.22, H * 0.5);
  }
  const t = new CanvasTexture(c);
  t.flipY = false;
  t.colorSpace = SRGBColorSpace;
  return t;
}

function panelTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function Cabin({ url, hovered, selected, onHover, onSelect, seat, lean, motion, daylight, weather, parked, ambient, screen, cluster, paused }: CabinProps) {
  const gltf = useGLTF(url, false, false);
  const scene = gltf.scene as Group;
  const { camera, gl, invalidate } = useThree();
  const cam = camera as PerspectiveCamera;
  const ray = useMemo(() => new Raycaster(), []);
  const mats = useRef(new Map<Mesh, { mat: MeshStandardMaterial; emissive: Color; intensity: number }>());
  const clickables = useRef<Mesh[]>([]);
  const ambMat = useRef<MeshStandardMaterial | null>(null);
  const skyMat = useRef<MeshBasicMaterial | null>(null);
  const screenMat = useRef<MeshBasicMaterial | null>(null);
  const clusterMat = useRef<MeshBasicMaterial | null>(null);
  const S = useRef({ base: new Vector3(-0.37, 1.14, 0.14), pos: new Vector3(-0.37, 1.14, 0.14), target: new Vector3(-0.37, 1.14, 0.14), yaw: 0, pitch: -0.2, fov: 76, fovTarget: 76, keys: new Set<string>(), t: 1 });
  const cb = useRef({ paused, motion, lean });
  cb.current = { paused, motion, lean };

  // Each mesh gets its own material once; the sky, screen and cluster get plain unlit materials the page draws on.
  useEffect(() => {
    const list: Mesh[] = [];
    scene.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      if (m.name === "decor_sky") {
        // Double-sided: the Blender sphere already has its normals turned inward, so BackSide (used before) culled all of it and the glass never showed a sky.
        const mb = new MeshBasicMaterial({ toneMapped: false, fog: false, side: DoubleSide });
        m.material = mb;
        skyMat.current = mb;
        return;
      }
      if (m.name === "obj_screen" || m.name === "obj_cluster") {
        // The exporter leaves out UVs for a material with no image, so map the flat panel from its own shape: u along x, v along y, facing the seats.
        const g = m.geometry;
        if (!g.attributes.uv) {
          g.computeBoundingBox();
          const bb = g.boundingBox!;
          const pos = g.attributes.position;
          const uv = new Float32Array(pos.count * 2);
          for (let i = 0; i < pos.count; i++) {
            uv[i * 2] = (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x || 1);
            uv[i * 2 + 1] = (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y || 1);
          }
          g.setAttribute("uv", new BufferAttribute(uv, 2));
        }
        const mb = new MeshBasicMaterial({ toneMapped: false });
        m.material = mb;
        (m.name === "obj_screen" ? screenMat : clusterMat).current = mb;
        list.push(m);
        return;
      }
      const mat = (m.material as MeshStandardMaterial).clone();
      m.material = mat;
      if (m.name === "obj_ambient") ambMat.current = mat;
      mats.current.set(m, { mat, emissive: mat.emissive.clone(), intensity: mat.emissiveIntensity });
      if (pickId(m)) list.push(m);
    });
    clickables.current = list;
    invalidate();
  }, [scene, invalidate]);

  // The glass shows the real hour: a sky gradient from night blue to day blue; by day and at dusk a generated sky photograph (work order 9 overnight art, R2-2a and R2-2c)
  // is laid over the upper half of the sphere instead (the horizon of the picture sits on the sphere's horizon, a ground gradient fills the lower half).
  // biome-ignore lint/correctness/useExhaustiveDependencies: the scene can replace the sky material held by the ref.
  useEffect(() => {
    if (!skyMat.current) return;
    const mb = skyMat.current;
    mb.map?.dispose();
    mb.map = skyTexture(daylight);
    mb.color.setScalar(1);
    mb.needsUpdate = true;
    invalidate();
    if (parked) {
      const small = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
      mb.map.dispose();
      mb.map = garageTexture(small ? 1024 : 2048);
      mb.needsUpdate = true;
      return;
    }
    // Plates: clear day, dusk (also the snow sky), the overcast rain sky by day and dusk, the night stars after dark. Phones get the half-size picture.
    const plate = weather === "rain" && daylight > 0.18 ? "sky-overcast-rain" : weather === "snow" && daylight > 0.18 ? "sky-dusk" : daylight > 0.55 ? "sky-clear-day" : daylight > 0.18 ? "sky-dusk" : "sky-night-stars";
    let cancelled = false;
    const img = new Image();
    const small = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    img.onload = () => {
      if (cancelled || skyMat.current !== mb) return;
      const W = small ? 960 : 1920;
      const c = document.createElement("canvas");
      c.width = W;
      c.height = W / 2;
      const g = c.getContext("2d")!;
      const ground = g.createLinearGradient(0, c.height / 2, 0, c.height);
      const gd = daylight > 0.55 ? ["#4a4d49", "#2b2d2b"] : ["#25232a", "#101014"];
      ground.addColorStop(0, gd[0]);
      ground.addColorStop(1, gd[1]);
      g.fillStyle = ground;
      g.fillRect(0, 0, W, c.height);
      g.drawImage(img, 0, 0, W, c.height / 2);
      const t = new CanvasTexture(c);
      t.flipY = false;
      t.colorSpace = SRGBColorSpace;
      mb.map?.dispose();
      mb.map = t;
      mb.color.setScalar(daylight > 0.55 ? 1 : daylight > 0.18 ? 0.78 : 0.9); // dusk is dimmer than the day plate
      mb.needsUpdate = true;
      invalidate();
    };
    img.src = `/views/skies/${plate}-${small ? 960 : 1920}.webp`;
    return () => {
      cancelled = true;
    };
  }, [daylight, weather, parked, scene, invalidate]);

  // The ambient strip is the car's state.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the scene can replace the light-strip material held by the ref.
  useEffect(() => {
    const m = ambMat.current;
    if (!m) return;
    m.color.set(ambient.color);
    m.emissive.set(ambient.color);
    m.emissiveIntensity = 1.6;
    invalidate();
  }, [ambient.color, scene, invalidate]);

  // The screen and the cluster show the live numbers (or "Saved data"): the page decides what is true; this only draws it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the scene can replace the display materials held by the refs.
  useEffect(() => {
    if (screenMat.current) {
      screenMat.current.map?.dispose();
      screenMat.current.map = panelTexture(512, 320, (g) => {
        g.fillStyle = "#07090d";
        g.fillRect(0, 0, 512, 320);
        g.fillStyle = "#f2efe8";
        g.textAlign = "center";
        g.font = "600 112px Inter, system-ui, sans-serif";
        g.fillText(screen.big, 256, 138);
        g.fillStyle = "rgba(242,239,232,0.82)";
        g.font = "500 30px Inter, system-ui, sans-serif";
        g.fillText(screen.line1, 256, 188);
        g.fillStyle = "rgba(242,239,232,0.6)";
        g.font = "400 26px Inter, system-ui, sans-serif";
        g.fillText(screen.line2, 256, 232);
        if (screen.line3) g.fillText(screen.line3, 256, 270);
      });
      screenMat.current.needsUpdate = true;
    }
    if (clusterMat.current) {
      clusterMat.current.map?.dispose();
      clusterMat.current.map = panelTexture(256, 64, (g) => {
        g.fillStyle = "#07090d";
        g.fillRect(0, 0, 256, 64);
        g.fillStyle = "#f2efe8";
        g.textAlign = "center";
        g.font = "600 34px Inter, system-ui, sans-serif";
        g.fillText(cluster, 128, 44);
      });
      clusterMat.current.needsUpdate = true;
    }
    invalidate();
  }, [screen.big, screen.line1, screen.line2, screen.line3, cluster, scene, invalidate]);

  // Highlight the object you point at; the lit things (screen, cluster, ambient) keep their own light.
  // biome-ignore lint/correctness/useExhaustiveDependencies: replacing the scene rebuilds the highlight material cache.
  useEffect(() => {
    for (const [mesh, o] of mats.current) {
      const id = pickId(mesh);
      if (id === "obj_ambient") continue;
      const on = id != null && (id === selected || id === hovered);
      o.mat.emissive.copy(on ? CHAMPAGNE : o.emissive);
      o.mat.emissiveIntensity = on ? (id === selected ? 0.12 : 0.06) : o.intensity;
    }
    invalidate();
  }, [selected, hovered, scene, invalidate]);

  // Sit in a seat: glide there (a cut with motion off), looking straight ahead.
  useEffect(() => {
    const node = scene.getObjectByName(seat.id);
    if (!node) return;
    node.updateWorldMatrix(true, false);
    const p = new Vector3();
    node.getWorldPosition(p);
    const s = S.current;
    s.base.copy(p);
    s.yaw = 0;
    s.pitch = seat.id === "view_screen" ? -0.12 : -0.2;
    if (!cb.current.motion) s.pos.copy(p);
    invalidate();
  }, [seat, scene, invalidate]);

  // Pointer: drag to look (mouse or finger), click to pick, wheel to zoom.
  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = "none";
    let drag: { id: number; x: number; y: number; moved: boolean; t0: number } | null = null;
    const ndc = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    };
    const pick = (e: PointerEvent) => {
      cam.updateMatrixWorld();
      ray.setFromCamera(ndc(e), cam);
      ray.far = 6;
      const h = ray.intersectObjects(clickables.current, false)[0];
      return h ? pickId(h.object) : null;
    };
    const down = (e: PointerEvent) => {
      if (cb.current.paused) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, t0: performance.now() };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const s = S.current;
      if (drag && drag.id === e.pointerId) {
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 4) drag.moved = true;
        if (drag.moved) {
          const k = (cam.fov / 76) * (e.pointerType === "touch" ? 0.0042 : 0.0034);
          s.yaw = MathUtils.clamp(s.yaw + dx * k, -2.0, 2.0);
          s.pitch = MathUtils.clamp(s.pitch + dy * k, -1.1, 1.0);
        }
        drag.x = e.clientX;
        drag.y = e.clientY;
        invalidate();
      } else if (e.pointerType === "mouse" && !cb.current.paused) {
        onHover(pick(e));
      }
    };
    const up = (e: PointerEvent) => {
      const d = drag;
      drag = null;
      if (!d || cb.current.paused) return;
      if (!d.moved && performance.now() - d.t0 < 400) {
        const id = pick(e);
        if (id) onSelect(id);
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      S.current.fovTarget = MathUtils.clamp(S.current.fovTarget + e.deltaY * 0.03, 34, 90);
      invalidate();
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
    };
  }, [gl, cam, ray, invalidate, onHover, onSelect]);

  // Keys held: arrows look, plus and minus zoom.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (cb.current.paused || (e.target instanceof Element && e.target.closest("input, textarea, select"))) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^Arrow/.test(e.code) || ["Equal", "Minus", "NumpadAdd", "NumpadSubtract"].includes(e.code)) {
        S.current.keys.add(e.code);
        e.preventDefault();
        invalidate();
      }
    };
    const up = (e: KeyboardEvent) => S.current.keys.delete(e.code);
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
    };
  }, [invalidate]);

  useFrame((state, rawDt) => {
    const s = S.current;
    const dt = Math.min(rawDt, 0.05);
    cam.rotation.order = "YXZ";
    const k = s.keys;
    if (k.size) {
      s.yaw = MathUtils.clamp(s.yaw + ((k.has("ArrowLeft") ? 1 : 0) - (k.has("ArrowRight") ? 1 : 0)) * 1.4 * dt, -2.0, 2.0);
      s.pitch = MathUtils.clamp(s.pitch + ((k.has("ArrowUp") ? 1 : 0) - (k.has("ArrowDown") ? 1 : 0)) * 1.0 * dt, -1.1, 1.0);
      s.fovTarget = MathUtils.clamp(s.fovTarget + ((k.has("Minus") || k.has("NumpadSubtract") ? 1 : 0) - (k.has("Equal") || k.has("NumpadAdd") ? 1 : 0)) * 40 * dt, 34, 90);
    }
    // Lean toward the screen: move the head forward and a little toward the middle, and narrow the view.
    const lean = cb.current.lean;
    s.target.copy(s.base);
    if (lean) {
      s.target.x = s.base.x * 0.35;
      s.target.y = s.base.y - 0.1;
      s.target.z = s.base.z - 0.38;
    }
    const a = cb.current.motion ? 1 - Math.exp(-6 * dt) : 1;
    s.pos.lerp(s.target, a);
    const ft = lean ? Math.min(s.fovTarget, 52) : s.fovTarget;
    s.fov += (ft - s.fov) * (cb.current.motion ? 1 - Math.exp(-7 * dt) : 1);
    cam.position.copy(s.pos);
    cam.rotation.set(s.pitch, s.yaw, 0);
    if (Math.abs(cam.fov - s.fov) > 0.02) {
      cam.fov = s.fov;
      cam.updateProjectionMatrix();
    }
    // The strip breathes when the car is charging (only with motion on).
    const m = ambMat.current;
    if (m) m.emissiveIntensity = ambient.pulse && cb.current.motion ? 1.0 + 0.9 * (0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 2.0)) : 1.6;
  });

  return <primitive object={scene} />;
}

export default function CabinCanvas({ onLost, onReady, ...p }: CabinProps & { onLost: () => void; onReady?: () => void }) {
  const lost = useRef(onLost);
  lost.current = onLost;
  const day = p.daylight;
  return (
    <Canvas
      frameloop="always"
      dpr={threeDpr()}
      camera={{ position: [-0.37, 1.14, 0.14], fov: 76, near: 0.02, far: 80 }}
      gl={{ antialias: true, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
      onCreated={({ gl, scene, camera }) => {
        // Test hook: ?debug3d lets a check script read the canvas (the page screenshot can crop a WebGL page).
        if (typeof location !== "undefined" && location.search.includes("debug3d")) (window as unknown as { __dbg3d?: unknown }).__dbg3d = { gl, scene, camera };
        gl.domElement.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          lost.current();
        });
      }}
      aria-label="Inside the car, 3D. Drag to look around; scroll to zoom."
    >
      <FrameRate />
      <color attach="background" args={["#05070c"]} />
      <Environment resolution={128} frames={1} environmentIntensity={0.6 + day * 0.6}>
        <Lightformer form="rect" intensity={1 + day * 4} color={day > 0.5 ? "#e8f1ff" : "#9fb4e0"} position={[0, 4, 0.5]} rotation-x={Math.PI / 2} scale={[3, 5, 1]} />
        <Lightformer form="rect" intensity={0.4} color={p.ambient.color} position={[0, 1, -3]} scale={[4, 0.6, 1]} />
      </Environment>
      <hemisphereLight args={["#c4cee6", "#1a1816", 0.9 + day * 1.0]} />
      <pointLight position={[0, 1.0, 0.1]} intensity={0.9} distance={4} color="#f4efe6" />
      <Cabin {...p} />
      <FirstSceneFrame onReady={onReady} />
    </Canvas>
  );
}
