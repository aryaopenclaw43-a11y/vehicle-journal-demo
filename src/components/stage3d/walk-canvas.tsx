"use client";

import { FirstSceneFrame } from "./first-scene-frame";
"use no memo";

// R3F mutates three.js objects by reference, which the React Compiler cannot model: this file opts out of it (work order 9).

import { useCallback, useEffect, useEffectEvent, useMemo, useRef } from "react";

import { cabinDaylight } from "@/app/(app)/_views/cabin/lighting";
import { FrameRate } from "./frame-rate";
import { buildOutside, OUTSIDE_LIMITS } from "./outside-world";
import { threeDpr, threeLow } from "@/lib/three-pref";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, useGLTF } from "@react-three/drei";
import { Box3, CanvasTexture, Color, DoubleSide, Mesh as ThreeMesh, MeshStandardMaterial as ThreeStd, Plane, PlaneGeometry, BoxGeometry, Group as ThreeGroup, SRGBColorSpace, EdgesGeometry, LineBasicMaterial, LineSegments, type PointLight, Matrix4, Raycaster, Vector2, Vector3, type Group, type Mesh, type MeshStandardMaterial, type Object3D, type PerspectiveCamera } from "three";

/**
 * The walk-around stage (work order 9, "Step inside" rebuilt as a first-person room). Mouse look with pointer lock (a drag where the browser refuses it, a thumb on
 * the phone), WASD walking with sprint and crouch, a gentle head bob (only with motion on), collision against the walls and against the car and the furniture, an aim
 * point that names what you are looking at, a walk-in entrance from the doorway, and a short "get in the car" move beside the driver's door.
 * It knows nothing about the page: ids and labels come from the room's manifest, and the page hears about everything through callbacks.
 */
export type WalkTeleport = { id: string; tick: number } | null;
/** The Garage that grows: which nodes are hidden, which are drawn as a faint chalk outline (what comes next), which fade in (just earned), the polished floor and the warm light. */
export type WalkGrowth = { hidden: string[]; ghost: string[]; fadeIn: string[]; polished: boolean; bright: boolean };

export type WalkProps = {
  url: string;
  attach?: { url: string; slot: string };
  labels: Record<string, string>;
  paused: boolean;
  motion: boolean;
  selected: string | null;
  hovered: string | null;
  onHover: (id: string | null) => void;
  onUse: (id: string) => void;
  onPinch?: (closer: boolean, target: string | null) => void;
  onPrompt: (text: string | null) => void;
  onLockChange: (locked: boolean) => void;
  onEnterCar: () => void;
  teleport: WalkTeleport;
  introTick: number;
  onIntroDone: () => void;
  keyTick: { code: string; tick: number } | null;
  growth?: WalkGrowth;
  weather?: "clear" | "cloud" | "rain" | "snow";
  level?: "room" | "model" | "object" | "detail";
  /** The object the Object and Detail levels look at (an obj_ id). */
  focus?: string | null;
  shot?: number; // a changing number asks for a Photograph (a PNG of the room)
  onShot?: (url: string) => void;
};

const CHAMPAGNE = new Color("#d9bf8c");
const RADIUS = 0.32;
const EYE = 1.65;
const EYE_CROUCH = 1.1;
const FLOOR = new Plane(new Vector3(0, 1, 0), 0);

function pickId(o: Object3D | null): string | null {
  // The outermost obj_ ancestor: a loaded mesh can sit under a group of the same name plus "_mesh".
  let id: string | null = null;
  for (let n: Object3D | null = o; n; n = n.parent) if (/^(obj_|part_)/.test(n.name)) id = n.name;
  return id;
}

const inOutside = (o: Object3D | null) => {
  for (let n = o; n; n = n.parent) if (n.name === "decor_outside") return true;
  return false;
};

const shown = (o: Object3D | null) => {
  for (let n = o; n; n = n.parent) if (!n.visible) return false;
  return true;
};

type Obstacle = { inv: Matrix4; mat: Matrix4; min: Vector3; max: Vector3 };

function Walker({ url, attach, labels, paused, motion, selected, hovered, onHover, onUse, onPinch, onPrompt, onLockChange, onEnterCar, teleport, introTick, onIntroDone, keyTick, growth, weather, level = "room", focus = null, shot = 0, onShot }: WalkProps) {
  const gltf = useGLTF(url, false, false);
  const scene = gltf.scene as Group;
  const extra = useGLTF(attach?.url ?? url, false, false);
  const { camera, gl, invalidate } = useThree();
  const cam = camera as PerspectiveCamera;

  useMemo(() => {
    if (!attach) return;
    const slot = scene.getObjectByName(attach.slot);
    const piece = (extra.scene as Group).clone(true);
    if (slot && !slot.getObjectByName(piece.name || "obj_car")) slot.add(piece);
  }, [attach, extra, scene]);

  // The world outside the open garage door, in real 3D (task F): driveway, lawns, street, hedges, trees, a lamp and a sky, by the real hour (`?light=day|night` overrides).
  useEffect(() => {
    const slot = scene.getObjectByName("slot_outside");
    if (!slot || slot.getObjectByName("decor_outside")) return;
    const small = window.matchMedia("(pointer: coarse)").matches || threeLow();
    const force = new URLSearchParams(window.location.search).get("light") ?? undefined;
    const world = buildOutside(cabinDaylight(Date.now(), force), small, () => invalidate(), new URLSearchParams(window.location.search).get("weather") ?? weather);
    // The slot sits beyond the door; the world is built in garage coordinates, so it hangs from the scene itself.
    scene.add(world.group);
    return () => {
      scene.remove(world.group);
      world.dispose();
    };
  }, [scene, invalidate, weather]);

  const mats = useRef(new Map<Mesh, { mat: MeshStandardMaterial; emissive: Color; intensity: number }>());
  const mats0 = mats;
  const clickables = useRef<Mesh[]>([]);
  const obstacles = useRef<Obstacle[] | null>(null);
  const bounds = useRef({ minX: -3.4, maxX: 3.4, minZ: -3.3, maxZ: 3.4 });
  const ray = useMemo(() => new Raycaster(), []);
  const lamp = useRef<PointLight>(null);
  const S = useRef({
    pos: new Vector3(0, 0, 3.3),
    vel: new Vector3(),
    yaw: 0,
    pitch: -0.08,
    eye: EYE,
    bob: 0,
    fov: 82,
    intro: null as null | { t: number; from: Vector3; to: Vector3; yaw: number },
    enter: null as null | { t: number; from: Vector3; to: Vector3; yaw0: number; yaw1: number; done: boolean },
    keys: new Set<string>(),
    walkTo: null as Vector3 | null,
    probe: 0,
    aim: null as string | null,
    nearDoor: false,
    locked: false,
  });
  const cb = useRef({ onHover, onUse, onPinch, onPrompt, onEnterCar, onIntroDone, onLockChange, labels, paused, motion, selected, level });
  cb.current = { onHover, onUse, onPinch, onPrompt, onEnterCar, onIntroDone, onLockChange, labels, paused, motion, selected, level };

  // Each mesh gets its own material once; the car is tinted to the owner's real paint, a dark glossy charcoal (checked against the owner's photos).
  // biome-ignore lint/correctness/useExhaustiveDependencies: attaching the separately loaded model adds meshes to the same scene.
  useEffect(() => {
    const GLOW: Record<string, [number, number, number]> = { wall: [0.065, 0.037, 0.021], floor: [0.067, 0.036, 0.018], ceiling: [0.033, 0.018, 0.009] };
    const list: Mesh[] = [];
    scene.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || mats.current.has(m) || inOutside(m)) return;
      if (!m.material) {
        console.warn("walk-canvas: mesh without a material skipped:", m.name);
        return;
      }
      const mat = (m.material as MeshStandardMaterial).clone();
      // The rebuilt car's own materials (hl_*: clear-coated charcoal paint, glass, lights, matte aero wheels) are authored in Blender and are left alone.
      if (pickId(m) === "obj_car" && !mat.name.startsWith("hl_")) {
        if (m.name.startsWith("car_wheel")) {
          // The owner's wheels: matte dark aero wheels (checked against the owner's photos), not glossy.
          mat.color.setRGB(0.3, 0.3, 0.32);
          mat.roughness = 0.62;
          mat.metalness = 0.35;
        } else {
          mat.color.setRGB(0.5, 0.52, 0.57);
          mat.roughness = 0.34;
          mat.metalness = 0.4;
        }
      }
      const glow = GLOW[mat.name];
      if (glow) {
        mat.emissive.setRGB(glow[0], glow[1], glow[2]);
        mat.emissiveMap = null;
        mat.emissiveIntensity = 1;
        mat.color.multiplyScalar(mat.name === "floor" ? 0.12 : 0.22);
      }
      m.material = mat;
      mats.current.set(m, { mat, emissive: mat.emissive.clone(), intensity: mat.emissiveIntensity });
      if (pickId(m)) list.push(m);
    });
    clickables.current = list;
  }, [scene, extra]);

  // Glow for the object you aim at and the one that is open.
  // biome-ignore lint/correctness/useExhaustiveDependencies: replacing the scene rebuilds the part material cache.
  useEffect(() => {
    for (const [mesh, o] of mats.current) {
      const id = pickId(mesh);
      const on = id != null && level !== "object" && level !== "detail" && (id === selected || id === hovered); // no glow while you look closely: it would tint what you came to see
      o.mat.emissive.copy(on ? CHAMPAGNE : o.emissive);
      o.mat.emissiveIntensity = on ? (id === selected ? 0.1 : 0.03) : o.intensity;
    }
    invalidate();
  }, [selected, hovered, level, scene, invalidate]);

  // Collision shapes: every low object as a box in its own space, so a car turned 28 degrees is blocked as a rotated box, not a bigger square.
  const buildObstacles = () => {
    const out: Obstacle[] = [];
    scene.updateMatrixWorld(true);
    const floor = scene.getObjectByName("shell_floor");
    if (floor) {
      const b = new Box3().setFromObject(floor);
      bounds.current = { minX: b.min.x + 0.38, maxX: b.max.x - 0.38, minZ: b.min.z + 0.38, maxZ: b.max.z - 0.38 };
    }
    scene.traverse((o) => {
      if (!/^(obj_|decor_bench)/.test(o.name) || o.parent?.name.startsWith("obj_") || !shown(o)) return;
      const world = new Box3().setFromObject(o);
      if (world.isEmpty() || world.min.y > 0.9 || world.max.y < 0.3) return; // wall things and tiny things do not block
      const inv = new Matrix4().copy(o.matrixWorld).invert();
      const local = new Box3();
      o.traverse((c) => {
        const m = c as Mesh;
        if (!m.isMesh) return;
        m.geometry.computeBoundingBox();
        local.union(m.geometry.boundingBox!.clone().applyMatrix4(new Matrix4().multiplyMatrices(inv, m.matrixWorld)));
      });
      if (!local.isEmpty()) out.push({ inv, mat: o.matrixWorld.clone(), min: local.min.clone(), max: local.max.clone() });
    });
    obstacles.current = out;
  };

  // The Garage that grows: hide what is not built yet (and drop it from collisions and picking), draw the next thing as a chalk outline, polish the floor, set the light.
  const chalk = useRef<LineSegments[]>([]);
  const fade = useRef<{ t: number; mats: MeshStandardMaterial[] } | null>(null);
  const gKey = growth ? `${growth.hidden.join()}|${growth.ghost.join()}|${growth.fadeIn.join()}|${growth.polished}|${growth.bright}` : "";
  const applyGrowth = useEffectEvent(() => {
    for (const l of chalk.current) {
      l.removeFromParent();
      l.geometry.dispose();
    }
    chalk.current = [];
    fade.current = null;
    if (!growth) return;
    scene.updateMatrixWorld(true);
    for (const name of growth.hidden) {
      const node = scene.getObjectByName(name);
      if (node) node.visible = false;
    }
    for (const name of growth.ghost) {
      const node = scene.getObjectByName(name);
      if (!node) continue;
      node.updateWorldMatrix(true, true);
      node.traverse((c) => {
        const m = c as Mesh;
        if (!m.isMesh) return;
        const line = new LineSegments(new EdgesGeometry(m.geometry, 25), new LineBasicMaterial({ color: "#e8e2d4", transparent: true, opacity: 0.5, depthWrite: false }));
        line.matrixAutoUpdate = false;
        line.matrix.copy(m.matrixWorld);
        line.matrixWorldNeedsUpdate = true;
        scene.add(line);
        chalk.current.push(line);
      });
    }
    // Nodes that are shown again (the switch went back to the full garage) become visible.
    scene.traverse((o) => {
      if (/^(obj_|decor_bench)/.test(o.name) && !growth.hidden.includes(o.name)) o.visible = true;
    });
    const mats: MeshStandardMaterial[] = [];
    for (const name of growth.fadeIn) {
      scene.getObjectByName(name)?.traverse((c) => {
        const m = c as Mesh;
        if (m.isMesh) mats.push(m.material as MeshStandardMaterial);
      });
    }
    for (const m of mats) {
      m.transparent = true;
      m.opacity = 0;
    }
    if (mats.length) fade.current = { t: 0, mats };
    // The polished floor and the warm light: the floor takes reflections, the walls and ceiling glow at full strength.
    for (const [mesh, o] of mats0.current) {
      const nm = o.mat.name;
      if (nm === "floor") {
        o.mat.roughness = growth.polished ? 0.28 : 0.92;
        o.mat.envMapIntensity = growth.polished ? 1.6 : 0.4;
      }
      if (nm === "floor" || nm === "wall" || nm === "ceiling") {
        o.intensity = growth.bright ? 1 : 0.55;
        o.mat.emissiveIntensity = o.intensity;
      }
      void mesh;
    }
    obstacles.current = null; // rebuild collisions for what is now standing
    invalidate();
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: growth values and either loaded model change which mesh instances are visible.
  useEffect(() => { applyGrowth(); }, [gKey, scene, extra]);

  // The Model level: the whole room from above, turning slowly, with the roof, the door wall and the outside faded away (the zoom ladder, work order 9 B3).
  useEffect(() => {
    const names = ["shell_ceiling", "shell_wall_front", "decor_door", "decor_outside"];
    const hide = level === "model";
    for (const n of names) {
      const o = scene.getObjectByName(n);
      if (o) o.visible = !hide;
    }
    if (hide) S.current.yaw = Math.PI * 0.8;
    invalidate();
  }, [level, scene, invalidate]);

  // The engraved base under the room in the Model level: a dark slab with the room standing on it and a line engraved into each edge of its top face
  // ("Garage - Model 3 - the day you looked"). Built in code (no picture, no credits); shown only in the Model level.
  const base = useRef<ThreeGroup | null>(null);
  useEffect(() => {
    const g = new ThreeGroup();
    g.name = "decor_base";
    const slab = new ThreeMesh(new BoxGeometry(9.0, 0.22, 8.8), new ThreeStd({ color: "#2a211b", roughness: 0.42, metalness: 0.15 }));
    slab.position.set(0, -0.14, 0);
    g.add(slab);
    const cv = document.createElement("canvas");
    cv.width = 2048;
    cv.height = 160;
    const c = cv.getContext("2d");
    if (c) {
      const day = new Date().toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric" });
      c.clearRect(0, 0, cv.width, cv.height);
      c.font = "600 74px Georgia, 'Times New Roman', serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      const text = `GARAGE  ·  MODEL 3  ·  ${day.toUpperCase()}`;
      c.fillStyle = "rgba(0,0,0,0.85)"; // the engraved groove: dark above and left, a thin catch-light below and right
      c.fillText(text, 1022, 78);
      c.fillStyle = "rgba(217,191,140,0.9)";
      c.fillText(text, 1026, 83);
      c.fillStyle = "rgba(60,46,32,1)";
      c.fillText(text, 1024, 80);
    }
    const tex = new CanvasTexture(cv);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new ThreeStd({ map: tex, transparent: true, roughness: 0.5, metalness: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: DoubleSide });
    const sides: [number, number, number][] = [[0, 4.2, 0], [Math.PI / 2, 0, 4.4], [Math.PI, -4.2, 0], [-Math.PI / 2, 0, -4.4]];
    for (const [rot, x, z] of sides) {
      const plane = new ThreeMesh(new PlaneGeometry(rot % Math.PI === 0 ? 7.6 : 7.4, 0.5), mat);
      plane.rotation.set(-Math.PI / 2, 0, 0);
      const holder = new ThreeGroup();
      holder.rotation.y = rot;
      plane.position.set(0, -0.026, 4.15);
      holder.add(plane);
      g.add(holder);
      void x; void z;
    }
    g.visible = false;
    scene.add(g);
    base.current = g;
    return () => {
      scene.remove(g);
      slab.geometry.dispose();
      (slab.material as ThreeStd).dispose();
      tex.dispose();
      mat.dispose();
      g.traverse((o) => { if ((o as ThreeMesh).isMesh && o !== slab) (o as ThreeMesh).geometry.dispose(); });
    };
  }, [scene]);
  useEffect(() => {
    if (base.current) base.current.visible = level === "model";
    invalidate();
  }, [level, invalidate]);

  // The Object and Detail levels: the camera circles the chosen object (drag, arrow keys, or slowly by itself with motion on). Object shows all of it; Detail is a close look.
  const orbit = useRef<{ id: string; c: Vector3; r: number; d: number; base: number; free: boolean; dir: number } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the object's size is read once per object; growth never changes it.
  useEffect(() => {
    if (level !== "object" && level !== "detail") return;
    const node = focus ? scene.getObjectByName(focus) : null;
    if (!node) return;
    if (orbit.current?.id !== focus) {
      node.updateWorldMatrix(true, true);
      const box = new Box3().setFromObject(node);
      const c = box.getCenter(new Vector3());
      const r = Math.max(0.18, box.getSize(new Vector3()).length() / 2);
      const s = S.current;
      const away = new Vector3(-c.x, 0, -c.z).normalize();
      // Against a wall: look straight at it from the room side; otherwise from the side of the room centre.
      s.yaw = box.min.z < -3.2 ? 0 : box.min.x < -3.4 ? Math.PI / 2 : box.max.x > 3.4 ? -Math.PI / 2 : Math.atan2(away.x, away.z);
      s.pitch = -0.35;
      // An object that stands against a wall can only be circled on the room side (the camera must not go through the wall); one standing free can be circled all the way round.
      const free = box.min.x > -3.0 && box.max.x < 3.0 && box.min.z > -2.8 && box.max.z < 2.8;
      orbit.current = { id: focus as string, c, r, d: r * 4 + 1.2, base: s.yaw, free, dir: 1 };
    }
    invalidate();
  }, [level, focus, scene, invalidate]);

  // Photograph: render one frame and hand a PNG to the page (the page saves it).
  const shotRef = useRef(0);
  const { gl: glr, scene: sc3, camera: cam3 } = useThree();
  useEffect(() => {
    if (!shot || shot === shotRef.current) return;
    shotRef.current = shot;
    glr.render(sc3, cam3);
    onShot?.(glr.domElement.toDataURL("image/png"));
  }, [shot, glr, sc3, cam3, onShot]);

  const place = useCallback((id: string) => {
    const node = scene.getObjectByName(id);
    if (!node) return;
    node.updateWorldMatrix(true, false);
    const p = new Vector3();
    node.getWorldPosition(p);
    const d = new Vector3();
    node.getWorldDirection(d);
    d.multiplyScalar(-1);
    const s = S.current;
    s.intro = null;
    s.enter = null;
    s.pos.set(p.x, 0, p.z);
    s.walkTo = null;
    s.vel.set(0, 0, 0);
    s.yaw = Math.atan2(-d.x, -d.z);
    s.pitch = Math.asin(Math.max(-1, Math.min(1, d.y)));
  }, [scene]);

  // The walk-in entrance: from outside the doorway, in over a couple of seconds, then the player is in control. A cut with motion off.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the entrance can be replayed without replacing the scene.
  useEffect(() => {
    const door = scene.getObjectByName("view_door");
    const s = S.current;
    const p = new Vector3(0, 0, 3.3);
    if (door) {
      door.updateWorldMatrix(true, false);
      door.getWorldPosition(p);
      p.y = 0;
    }
    const to = p.clone();
    s.yaw = 0;
    s.pitch = -0.08;
    s.vel.set(0, 0, 0);
    s.enter = null;
    s.walkTo = null;
    if (!cb.current.motion) {
      s.intro = null;
      s.pos.copy(to);
      cb.current.onIntroDone();
    } else {
      s.pos.set(to.x, 0, to.z + 3.4);
      s.intro = { t: 0, from: s.pos.clone(), to, yaw: 0 };
    }
    invalidate();
  }, [introTick, scene, invalidate]);

  useEffect(() => {
    if (teleport) place(teleport.id);
  }, [teleport, place]);

  // Keys held down. E uses what you aim at, F gets in the car, C crouches while held.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest("input, textarea, select")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (cb.current.paused) return;
      S.current.keys.add(e.code);
      if (/^(Arrow|Space)/.test(e.code) || ["KeyW", "KeyA", "KeyS", "KeyD"].includes(e.code)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => S.current.keys.delete(e.code);
    const blur = () => S.current.keys.clear();
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // Getting in: step beside the driver's door, face the car, drop to seat height, then hand over to the page (which opens the Cabin).
  const startEnter = useCallback(() => {
    const car = scene.getObjectByName("obj_car");
    if (!car) return;
    car.updateWorldMatrix(true, false);
    const door = new Vector3(-1.45, 0, -0.15).applyMatrix4(car.matrixWorld);
    const target = new Vector3(-0.85, 0, -0.15).applyMatrix4(car.matrixWorld);
    const s = S.current;
    const yaw1 = Math.atan2(-(target.x - door.x), -(target.z - door.z));
    let yaw0 = s.yaw;
    while (yaw1 - yaw0 > Math.PI) yaw0 += Math.PI * 2;
    while (yaw1 - yaw0 < -Math.PI) yaw0 -= Math.PI * 2;
    s.enter = { t: 0, from: s.pos.clone(), to: door.setY(0), yaw0, yaw1, done: false };
    if (!cb.current.motion) s.enter.t = 1;
  }, [scene]);

  // One-shot keys sent by the page (E, F): so the page owns what they mean.
  useEffect(() => {
    if (!keyTick || cb.current.paused || S.current.intro || S.current.enter) return;
    const s = S.current;
    if (keyTick.code === "KeyE" && s.aim) cb.current.onUse(s.aim);
    if (keyTick.code === "KeyF" && s.nearDoor) startEnter();
  }, [keyTick, startEnter]);

  // Pointer: mouse look with pointer lock, a drag where the browser refuses it, a thumb on a phone (left side walks, right side looks).
  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = "none";
    const SENS = 0.0022;
    const pointers = new Map<number, { role: "look" | "mouse"; sx: number; sy: number; lx: number; ly: number; t0: number; moved: boolean }>();
    let pinch: { distance: number; stepped: boolean } | null = null;
    const touches = () => [...pointers.values()].filter(({ role }) => role !== "mouse");
    const look = (dx: number, dy: number, k = SENS) => {
      const s = S.current;
      s.yaw -= dx * k;
      s.pitch = Math.max(-1.25, Math.min(1.25, s.pitch - dy * k));
      invalidate();
    };
    const tap = (clientX: number, clientY: number) => {
      const r = el.getBoundingClientRect();
      const hit = pick(((clientX - r.left) / r.width) * 2 - 1, -(((clientY - r.top) / r.height) * 2 - 1));
      if (hit) cb.current.onUse(hit);
      return !!hit;
    };
    const tapFloor = (clientX: number, clientY: number) => {
      const s = S.current;
      if (cb.current.level !== "room" || s.intro || s.enter) return;
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new Vector2((clientX - r.left) / r.width * 2 - 1, 1 - (clientY - r.top) / r.height * 2), cam);
      const target = ray.ray.intersectPlane(FLOOR, new Vector3());
      if (target && target.distanceTo(s.pos) <= 8) {
        s.walkTo = target;
        s.vel.set(0, 0, 0);
        invalidate();
      }
    };
    const pick = (nx: number, ny: number): string | null => {
      ray.setFromCamera(new Vector2(nx, ny), cam);
      ray.far = 4.5;
      const h = ray.intersectObjects(clickables.current, false).find((x) => shown(x.object));
      return h ? pickId(h.object) : null;
    };
    const down = (e: PointerEvent) => {
      if (cb.current.paused) return;
      const role = e.pointerType === "touch" ? "look" : "mouse";
      S.current.walkTo = null;
      pointers.set(e.pointerId, { role, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, t0: performance.now(), moved: false });
      el.setPointerCapture(e.pointerId);
      if (e.pointerType === "touch" && !pinch) {
        const [a, b] = touches();
        if (a && b) {
          pinch = { distance: Math.max(1, Math.hypot(a.lx - b.lx, a.ly - b.ly)), stepped: false };
        }
      }
    };
    const move = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (S.current.locked && e.pointerType === "mouse") return look(e.movementX, e.movementY);
      if (!p) return;
      if (pinch && p.role !== "mouse") {
        p.lx = e.clientX;
        p.ly = e.clientY;
        const [a, b] = touches();
        if (!a || !b || pinch.stepped || cb.current.paused) return;
        const ratio = Math.hypot(a.lx - b.lx, a.ly - b.ly) / pinch.distance;
        if (ratio > 1.22 || ratio < 0.82) {
          pinch.stepped = true;
          const rect = el.getBoundingClientRect();
          const x = (a.lx + b.lx) / 2;
          const y = (a.ly + b.ly) / 2;
          const target = cb.current.level === "room" && ratio > 1
            ? pick((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2)
            : null;
          cb.current.onPinch?.(ratio > 1, target);
        }
        return;
      }
      if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 6) p.moved = true;
      if (p.moved) look(e.clientX - p.lx, e.clientY - p.ly, p.role === "look" ? 0.0042 : SENS);
      p.lx = e.clientX;
      p.ly = e.clientY;
    };
    const up = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);
      if (!p) return;
      if (pinch && p.role !== "mouse") {
        if (touches().length === 0) pinch = null;
        return;
      }
      const quick = performance.now() - p.t0 < 350 && !p.moved;
      if (!quick || cb.current.paused || e.type === "pointercancel") return;
      if (p.role === "look") {
        if (!tap(e.clientX, e.clientY)) tapFloor(e.clientX, e.clientY);
      }
      else if (S.current.locked) {
        if (S.current.aim) cb.current.onUse(S.current.aim);
      } else if (!tap(e.clientX, e.clientY)) {
        try {
          void el.requestPointerLock();
        } catch {
          /* the drag still works */
        }
      }
    };
    const lockChange = () => {
      const on = document.pointerLockElement === el;
      S.current.locked = on;
      cb.current.onLockChange(on);
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    document.addEventListener("pointerlockchange", lockChange);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      document.removeEventListener("pointerlockchange", lockChange);
      if (document.pointerLockElement === el) document.exitPointerLock();
    };
  }, [gl, cam, ray, invalidate]);

  // A drawer or anything else on top gives the mouse back.
  useEffect(() => {
    if (paused && document.pointerLockElement) document.exitPointerLock();
    if (paused) {
      S.current.keys.clear();
      S.current.walkTo = null;
    }
  }, [paused]);

  useEffect(() => {
    if (level !== "room") S.current.walkTo = null;
  }, [level]);

  useFrame((_, rawDt) => {
    const s = S.current;
    const dt = Math.min(rawDt, 0.05);

    cam.rotation.order = "YXZ";
    if (fade.current) {
      const f = fade.current;
      f.t += dt / 2.6;
      const k = Math.min(1, f.t);
      for (const m of f.mats) m.opacity = k * k * (3 - 2 * k);
      if (k >= 1) {
        for (const m of f.mats) m.transparent = false;
        fade.current = null;
      }
    }
    if (!obstacles.current && (!attach || scene.getObjectByName("obj_car"))) buildObstacles();

    if ((level === "object" || level === "detail") && orbit.current) {
      const o = orbit.current;
      const k = s.keys;
      s.yaw += ((k.has("ArrowLeft") ? 1 : 0) - (k.has("ArrowRight") ? 1 : 0)) * 1.6 * dt;
      s.pitch = Math.max(-1.0, Math.min(0.15, s.pitch + ((k.has("ArrowDown") ? 1 : 0) - (k.has("ArrowUp") ? 1 : 0)) * 0.9 * dt));
      if (cb.current.motion && !s.locked && k.size === 0 && level === "object") s.yaw += dt * 0.14 * (o.free ? 1 : o.dir);
      if (!o.free) {
        const lo = o.base - 1.25;
        const hi = o.base + 1.25;
        if (s.yaw > hi) { s.yaw = hi; o.dir = -1; }
        if (s.yaw < lo) { s.yaw = lo; o.dir = 1; }
      }
      const want = Math.min(4.3, level === "object" ? o.r * 2.6 + 0.6 : o.r * 1.45 + 0.3); // a big object (the car) is looked at from inside the room
      o.d += (want - o.d) * (cb.current.motion ? 1 - Math.exp(-5 * dt) : 1);
      const cp = Math.cos(s.pitch);
      cam.position.set(o.c.x + Math.sin(s.yaw) * cp * o.d, o.c.y - Math.sin(s.pitch) * o.d, o.c.z + Math.cos(s.yaw) * cp * o.d);
      cam.lookAt(o.c);
      // On a tall phone window the horizontal angle would be tiny, so the vertical angle grows until at least 62 (Object) or 48 (Detail) degrees fit across.
      const across = ((level === "object" ? 72 : 48) * Math.PI) / 180;
      const wantFov = Math.min(100, Math.max(level === "object" ? 52 : 42, (2 * Math.atan(Math.tan(across / 2) / Math.max(0.3, cam.aspect)) * 180) / Math.PI));
      s.fov += (wantFov - s.fov) * (1 - Math.exp(-6 * dt));
      if (Math.abs(cam.fov - s.fov) > 0.05) {
        cam.fov = s.fov;
        cam.updateProjectionMatrix();
      }
      lamp.current?.position.copy(cam.position);
      return;
    }
    if (level === "model") {
      if (cb.current.motion && !s.locked) s.yaw += dt * 0.12;
      const R = 9.5;
      cam.position.set(Math.sin(s.yaw) * R, 7.2, Math.cos(s.yaw) * R);
      cam.lookAt(0, 0.4, 0);
      s.fov += (50 - s.fov) * (1 - Math.exp(-6 * dt));
      if (Math.abs(cam.fov - s.fov) > 0.05) {
        cam.fov = s.fov;
        cam.updateProjectionMatrix();
      }
      return;
    }
    if (s.intro) {
      s.intro.t += dt / 2.8;
      const k = Math.min(1, s.intro.t);
      const e = 1 - Math.pow(1 - k, 3);
      s.pos.lerpVectors(s.intro.from, s.intro.to, e);
      s.eye = EYE - 0.1 * (1 - e);
      if (k >= 1) {
        s.intro = null;
        cb.current.onIntroDone();
      }
    } else if (s.enter) {
      s.enter.t += dt / 1.1;
      const k = Math.min(1, s.enter.t);
      const e = k * k * (3 - 2 * k);
      s.pos.lerpVectors(s.enter.from, s.enter.to, e);
      s.yaw = s.enter.yaw0 + (s.enter.yaw1 - s.enter.yaw0) * e;
      s.pitch += (-0.12 - s.pitch) * Math.min(1, dt * 5);
      s.eye = EYE - (EYE - 1.15) * e;
      if (k >= 1 && !s.enter.done) {
        s.enter.done = true;
        cb.current.onEnterCar();
      }
    } else if (!cb.current.paused) {
      const k = s.keys;
      let f = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
      let r = (k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0);
      const turn = (k.has("ArrowLeft") ? 1 : 0) - (k.has("ArrowRight") ? 1 : 0);
      if (f || r || turn) s.walkTo = null;
      if (turn) s.yaw += turn * 1.9 * dt;
      const len = Math.hypot(f, r);
      if (len > 1) {
        f /= len;
        r /= len;
      }
      const crouch = k.has("KeyC");
      const sprint = (k.has("ShiftLeft") || k.has("ShiftRight")) && f > 0 && !crouch;
      const speed = crouch ? 0.9 : sprint ? 3.4 : 1.8;
      const sin = Math.sin(s.yaw);
      const cos = Math.cos(s.yaw);
      const wx = (-sin * f + cos * r) * speed;
      const wz = (-cos * f - sin * r) * speed;
      const a = 1 - Math.exp(-(len > 0 ? 9 : 12) * dt);
      s.vel.x += (wx - s.vel.x) * a;
      s.vel.z += (wz - s.vel.z) * a;
      const prevZ = s.pos.z;
      s.pos.x += s.vel.x * dt;
      s.pos.z += s.vel.z * dt;
      collide(s.pos, prevZ);
      if (s.walkTo) {
        // Sample the same collision bounds even when reduced motion moves in one frame.
        const delta = s.walkTo.clone().sub(s.pos);
        const distance = delta.length();
        const span = cb.current.motion ? Math.min(distance, dt * 1.8) : distance;
        const steps = Math.max(1, Math.ceil(span / 0.08));
        const step = delta.normalize().multiplyScalar(span / steps);
        for (let i = 0; i < steps; i += 1) {
          const next = s.pos.clone().add(step);
          const desired = next.clone();
          collide(next, s.pos.z);
          if (next.distanceToSquared(desired) > 0.0001) { s.walkTo = null; break; }
          s.pos.copy(next);
        }
        if (span === distance) s.walkTo = null;
      }
      const moving = Math.hypot(s.vel.x, s.vel.z);
      if (cb.current.motion && moving > 0.2) s.bob += moving * dt * 2.6;
      s.eye += ((crouch ? EYE_CROUCH : EYE) - s.eye) * (1 - Math.exp(-9 * dt));
      // Wide lens: about 90 degrees across (100 when running), whatever shape the window is; the vertical angle stays between 62 and 96.
      const wide = (sprint && moving > 1 ? 100 : 90) * (Math.PI / 180);
      const v = Math.max(62, Math.min(96, ((2 * Math.atan(Math.tan(wide / 2) / Math.max(0.3, cam.aspect))) * 180) / Math.PI));
      s.fov += (v - s.fov) * (1 - Math.exp(-6 * dt));
    }

    const bob = cb.current.motion && !s.intro && !s.enter ? Math.sin(s.bob) * Math.min(0.022, Math.hypot(s.vel.x, s.vel.z) * 0.012) : 0;
    cam.position.set(s.pos.x, s.eye + bob, s.pos.z);
    cam.rotation.set(s.pitch, s.yaw, 0);
    // A soft warm fill that walks with you, so what you stand next to is never black.
    lamp.current?.position.set(s.pos.x, s.eye + 0.1, s.pos.z);
    // Car doors (the rebuilt car has four separate, hinged doors): the driver's door opens as you come to it and stays open while you get in;
    // every door opens while the car is selected. With motion off they snap instead of swinging.
    {
      const want = cb.current.selected === "obj_car" ? 1 : 0;
      const driver = s.nearDoor || s.enter ? 1 : want;
      const targets: Record<string, number> = { car_door_fl: driver, car_door_fr: want, car_door_rl: want, car_door_rr: want };
      for (const name in targets) {
        const d = scene.getObjectByName(name);
        if (!d) continue;
        const cur = (d.userData.open as number | undefined) ?? 0;
        const t = targets[name];
        const next = !cb.current.motion ? t : cur + Math.sign(t - cur) * Math.min(Math.abs(t - cur), dt / 0.7);
        if (next !== cur) {
          d.userData.open = next;
          d.rotation.y = (name.endsWith("l") ? 1 : -1) * (next * next * (3 - 2 * next)) * 0.96; // left doors turn one way, right doors the other
        }
      }
    }
    if (Math.abs(cam.fov - s.fov) > 0.05) {
      cam.fov = s.fov;
      cam.updateProjectionMatrix();
    }

    // What you are looking at, ten times a second.
    s.probe += dt;
    if (s.probe > 0.1) {
      s.probe = 0;
      let id: string | null = null;
      if (!cb.current.paused && !s.intro && !s.enter) {
        cam.updateMatrixWorld();
        ray.setFromCamera(new Vector2(0, 0), cam);
        ray.far = 4.2;
        const h = ray.intersectObjects(clickables.current, false).find((x) => shown(x.object));
        id = h ? pickId(h.object) : null;
      }
      s.nearDoor = false;
      const car = scene.getObjectByName("obj_car");
      if (car && !cb.current.paused && !s.intro && !s.enter) {
        const local = car.worldToLocal(new Vector3(s.pos.x, 0, s.pos.z));
        s.nearDoor = Math.hypot(local.x + 1.45, local.z + 0.15) < 1.1;
      }
      if (id !== s.aim) {
        s.aim = id;
        cb.current.onHover(id);
      }
      const parts: string[] = [];
      if (id) parts.push(`E · ${cb.current.labels[id] ?? "Look closer"}`);
      if (s.nearDoor) parts.push("F · Get in the car");
      cb.current.onPrompt(parts.length ? parts.join("     ") : null);
    }
  });

  function collide(p: Vector3, prevZ: number) {
    const b = bounds.current;
    const WZ = OUTSIDE_LIMITS.wallZ;
    const doorHalf = 1.85;
    const wasOutside = prevZ > WZ + 0.45;
    if (Math.abs(p.x) > doorHalf) {
      if (wasOutside) p.z = Math.max(p.z, WZ + 0.45); // the front wall is solid outside too
      else if (prevZ > b.maxZ) p.x = Math.sign(p.x) * doorHalf; // in the doorway: stay in the opening
      else p.z = Math.min(p.z, b.maxZ); // inside: the wall stops you
    }
    if (p.z > b.maxZ || wasOutside) {
      // Outside (or passing through the door): the driveway, lawns and sidewalk up to the street.
      p.x = Math.max(-OUTSIDE_LIMITS.halfX, Math.min(OUTSIDE_LIMITS.halfX, p.x));
      p.z = Math.min(OUTSIDE_LIMITS.maxZ, p.z);
      p.z = Math.max(b.minZ, p.z);
    } else {
      p.x = Math.max(b.minX, Math.min(b.maxX, p.x));
      p.z = Math.max(b.minZ, Math.min(b.maxZ, p.z));
    }
    for (const o of obstacles.current ?? []) {
      const l = new Vector3(p.x, 0, p.z).applyMatrix4(o.inv);
      const minX = o.min.x - RADIUS;
      const maxX = o.max.x + RADIUS;
      const minZ = o.min.z - RADIUS;
      const maxZ = o.max.z + RADIUS;
      if (l.x <= minX || l.x >= maxX || l.z <= minZ || l.z >= maxZ) continue;
      const d = [l.x - minX, maxX - l.x, l.z - minZ, maxZ - l.z];
      const i = d.indexOf(Math.min(...d));
      if (i === 0) l.x = minX;
      else if (i === 1) l.x = maxX;
      else if (i === 2) l.z = minZ;
      else l.z = maxZ;
      l.applyMatrix4(o.mat);
      p.x = l.x;
      p.z = l.z;
    }
  }

  return (
    <>
      <pointLight ref={lamp} intensity={0.9} distance={5.5} decay={1.6} color="#ffe2b8" />
      <primitive object={scene} />
    </>
  );
}

export default function WalkCanvas({ onLost, onReady, ...p }: WalkProps & { onLost: () => void; onReady?: () => void }) {
  const lost = useRef(onLost);
  lost.current = onLost;
  return (
    <Canvas
      frameloop="always"
      dpr={threeDpr()}
      camera={{ position: [0, 1.65, 6.7], fov: 82, near: 0.05, far: 400 }}
      gl={{ antialias: !threeLow(), powerPreference: threeLow() ? "low-power" : "high-performance", toneMappingExposure: 1.1 }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          lost.current();
        });
      }}
      aria-label="The garage, first person. Click to look around with the mouse; W A S D to walk."
    >
      <FrameRate />
      <color attach="background" args={["#0b0c0f"]} />
      <Environment resolution={threeLow() ? 128 : 256} frames={1} environmentIntensity={1.0}>
        <Lightformer form="rect" intensity={3.5} color="#ffe6c4" position={[-2.7, 2.9, -2.4]} rotation-x={Math.PI / 2} scale={[1.0, 0.1, 1]} />
        <Lightformer form="rect" intensity={3.5} color="#ffe6c4" position={[-0.35, 2.9, -2.4]} rotation-x={Math.PI / 2} scale={[1.0, 0.1, 1]} />
        <Lightformer form="rect" intensity={3.5} color="#ffe6c4" position={[2.0, 2.9, -2.4]} rotation-x={Math.PI / 2} scale={[1.0, 0.1, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#2b3d62" position={[-0.4, 2.5, -3.6]} scale={[4.7, 0.6, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#5a4c3d" position={[0, 0.05, 0]} rotation-x={-Math.PI / 2} scale={[6, 7, 1]} />
        <Lightformer form="rect" intensity={1.0} color="#ffd9a8" position={[2.45, 0.9, -0.6]} rotation-x={-Math.PI / 2} scale={[0.8, 1.5, 1]} />
      </Environment>
      <hemisphereLight args={["#9ea3b0", "#1c1812", p.growth && !p.growth.bright ? 0.6 : 1.0]} />
      <directionalLight position={[1.5, 3.5, 2.5]} intensity={1.0} color="#ffe9cc" />
      <Walker {...p} />
      <FirstSceneFrame onReady={onReady} />
    </Canvas>
  );
}
