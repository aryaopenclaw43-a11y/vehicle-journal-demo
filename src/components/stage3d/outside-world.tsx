"use client";
"use no memo";

// R3F-adjacent plain three.js: opts out of the React Compiler like walk-canvas.tsx (work order 9, task F).

import {
  BackSide,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  RepeatWrapping,
  type Object3D,
} from "three";

/**
 * The world outside the open garage door, in real 3D (work order 9, task F): a driveway, lawns, sidewalk, a street with a dashed line, hedges, a few trees,
 * a street lamp and a sky dome. Everything is flat-lit (no scene lights needed) and tinted by `day` (0 = night, 1 = day) so it follows the real hour.
 * The sky is the generated sky plate for the hour (clear day, dusk, night stars; see docs/VISUAL_ASSETS.md), laid over a half dome with its thin tree line at
 * the horizon. Built from primitives to stay inside the phone budget (about 20 draw calls).
 *
 * Coordinates are the garage's: the front wall is at z = 3.7, the driveway runs toward +z, the street is at z 14.6 to 21.
 */
export const OUTSIDE_LIMITS = { wallZ: 3.7, maxZ: 13.6, halfX: 9 };

function tint(hex: string, day: number): Color {
  const c = new Color(hex);
  const k = 0.1 + 0.9 * day;
  // Dusk and night shift toward blue.
  c.r *= k * (0.62 + 0.38 * day);
  c.g *= k * (0.72 + 0.28 * day);
  c.b *= k * (0.95 + 0.05 * day) + (1 - day) * 0.025;
  return c;
}

function asphaltTexture(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#6b6c70";
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const v = 80 + Math.random() * 60;
    g.fillStyle = `rgb(${v},${v},${v + 4})`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 1.5, 1.5);
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  return t;
}

function grassTexture(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#5c6b3a";
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1400; i++) {
    const v = Math.random();
    g.fillStyle = v < 0.5 ? "#4f5e31" : v < 0.85 ? "#6f7d44" : "#8a7c3c"; // some autumn yellow
    g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  return t;
}

function glowTexture(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  r.addColorStop(0, "rgba(255,196,110,0.85)");
  r.addColorStop(0.35, "rgba(255,170,80,0.28)");
  r.addColorStop(1, "rgba(255,150,60,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

export type OutsideHandle = { group: Group; dispose: () => void };

export function buildOutside(day: number, small: boolean, onLoad: () => void, weather?: string): OutsideHandle {
  const group = new Group();
  group.name = "decor_outside";
  const owned: { dispose: () => void }[] = [];
  const own = <T extends { dispose: () => void }>(o: T): T => (owned.push(o), o);
  const basic = (hex: string, d = day) => own(new MeshBasicMaterial({ color: tint(hex, d), toneMapped: false }));
  const add = (o: Object3D) => {
    group.add(o);
    return o;
  };
  const flat = (w: number, h: number, mat: MeshBasicMaterial, x: number, z: number, y: number) => {
    const m = new Mesh(own(new PlaneGeometry(w, h)), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    add(m);
    return m;
  };

  // Sky: the generated plate on a half dome (the plate's thin tree line lands on the horizon).
  const plate = weather === "rain" && day > 0.18 ? "sky-overcast-rain" : weather === "snow" && day > 0.18 ? "sky-dusk" : day > 0.55 ? "sky-clear-day" : day > 0.18 ? "sky-dusk" : "sky-night-stars";
  const skyMat = own(new MeshBasicMaterial({ side: BackSide, toneMapped: false, fog: false, color: new Color(0.55, 0.57, 0.62) }));
  const sky = new Mesh(own(new SphereGeometry(180, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2)), skyMat);
  sky.position.set(0, -0.2, 8);
  sky.rotation.y = Math.PI * 0.5;
  sky.renderOrder = -10;
  add(sky);
  const tex = own(new TextureLoader().load(`/views/skies/${plate}-${small ? 960 : 1920}.webp`, () => {
    skyMat.needsUpdate = true;
    onLoad();
  }));
  tex.colorSpace = SRGBColorSpace;
  skyMat.map = tex;
  // The photographs are lit for their hour already; dim only a little more at dusk so the street reads against them.
  skyMat.color.setScalar(plate === "sky-clear-day" ? 1 : plate === "sky-overcast-rain" ? 0.9 : plate === "sky-dusk" ? 0.85 : 1);
  skyMat.needsUpdate = true;

  // Ground: lawn everywhere, then the slab, sidewalk and street on top.
  const asphalt = own(asphaltTexture());
  asphalt.repeat.set(6, 6);
  const grass = own(grassTexture());
  grass.repeat.set(40, 40);
  const lawn = own(new MeshBasicMaterial({ map: grass, color: tint("#ffffff", day), toneMapped: false }));
  flat(300, 300, lawn, 0, 8, -0.02);
  const road = own(new MeshBasicMaterial({ map: asphalt, color: tint("#ffffff", day), toneMapped: false }));
  const drive = flat(4.6, 10.9, road, 0, 3.7 + 10.9 / 2 - 0.2, 0.004); // the driveway, wall to sidewalk
  drive.name = "drive";
  flat(300, 6.5, road, 0, 18, 0.004); // the street
  const walk = basic("#a9a69e");
  flat(300, 1.5, walk, 0, 14.15, 0.012); // sidewalk
  flat(4.6, 1.5, walk, 0, 14.15, 0.014); // the driveway crosses it
  const curb = basic("#8c8a84");
  flat(300, 0.18, curb, 0, 14.95, 0.02);
  // Apron in front of the door, and the sidewalk joints.
  flat(4.8, 0.8, basic("#9a9890"), 0, 3.95, 0.01);
  const dash = basic("#d8c36a");
  for (let z = -40; z < 40; z += 5) flat(2.2, 0.14, dash, z, 18, 0.008).rotation.z = Math.PI / 2;
  const joints = basic("#7d7b75");
  for (let x = -30; x <= 30; x += 1.5) flat(0.04, 1.5, joints, x, 14.15, 0.016);

  // Hedges either side of the driveway, a mailbox-height low wall, and two shrubs.
  const hedgeGeo = own(new BoxGeometry(1, 1, 1));
  const hedgeMat = basic("#3d5a2c");
  const hedgeTop = basic("#4c6b35");
  const hedge = (x: number, z: number, w: number, d: number, h: number) => {
    const m = new Mesh(hedgeGeo, hedgeMat);
    m.scale.set(w, h, d);
    m.position.set(x, h / 2, z);
    add(m);
    const t = new Mesh(hedgeGeo, hedgeTop);
    t.scale.set(w * 0.96, 0.08, d * 0.96);
    t.position.set(x, h + 0.02, z);
    add(t);
  };
  for (const sx of [-1, 1]) {
    hedge(sx * 3.2, 8.4, 0.85, 8.6, 1.05);
    hedge(sx * 6.4, 13.2, 7.0, 0.8, 0.9);
  }
  hedge(-3.2, 4.4, 1.0, 1.0, 1.4);

  // Trees: a trunk and two rounded crowns in autumn yellow and green, scattered on the lawns and beyond the street.
  const trunkMat = basic("#4a3a2c");
  const trunkGeo = own(new CylinderGeometry(0.16, 0.24, 1, 8));
  const crownGeo = own(new SphereGeometry(1, 12, 8));
  const crownMats = [basic("#c9a43a"), basic("#b88a2c"), basic("#6f8a3a"), basic("#9a6b2a")];
  const treeSpots: [number, number, number][] = [
    [-5.4, 7.2, 1.0], [5.8, 6.4, 1.15], [-9.5, 11.5, 1.3], [9.8, 10.2, 1.2], [-14, 6, 1.5], [15, 5, 1.4], [-22, 14, 1.6], [24, 13, 1.7],
    [-6, 27, 1.8], [4, 28, 1.6], [16, 27, 2.0], [-18, 29, 2.0], [28, 29, 1.9], [-30, 25, 1.8],
  ];
  treeSpots.forEach(([x, z, s], i) => {
    const tr = new Mesh(trunkGeo, trunkMat);
    tr.scale.set(s, 3.2 * s, s);
    tr.position.set(x, 1.6 * s, z);
    add(tr);
    const cr = new Mesh(crownGeo, crownMats[i % crownMats.length]);
    cr.scale.set(1.6 * s, 1.5 * s, 1.6 * s);
    cr.position.set(x, 3.9 * s, z);
    add(cr);
    const cr2 = new Mesh(crownGeo, crownMats[(i + 1) % crownMats.length]);
    cr2.scale.set(1.1 * s, 1.0 * s, 1.1 * s);
    cr2.position.set(x + 0.5 * s, 5.0 * s, z - 0.2 * s);
    add(cr2);
  });
  const pineGeo = own(new ConeGeometry(1, 1, 10));
  const pineMat = basic("#27402b");
  [[-12, 9], [13, 8], [-26, 20], [30, 20], [0, 32]].forEach(([x, z]) => {
    const p = new Mesh(pineGeo, pineMat);
    p.scale.set(2.2, 9, 2.2);
    p.position.set(x, 4.5, z);
    add(p);
  });

  // The street lamp on the sidewalk, left of the driveway: pole, arm, lamp head, and a pool of light on the asphalt at night.
  const poleMat = basic("#2a2c30", 1);
  const lampX = -3.4;
  const lampZ = 14.5;
  const pole = new Mesh(own(new CylinderGeometry(0.06, 0.09, 6.2, 10)), poleMat);
  pole.position.set(lampX, 3.1, lampZ);
  add(pole);
  const arm = new Mesh(own(new BoxGeometry(1.4, 0.07, 0.07)), poleMat);
  arm.position.set(lampX + 0.65, 6.15, lampZ);
  add(arm);
  const on = day < 0.5;
  const head = new Mesh(own(new BoxGeometry(0.55, 0.09, 0.26)), own(new MeshBasicMaterial({ color: on ? new Color("#ffd89a") : new Color("#4a4c50"), toneMapped: false })));
  head.position.set(lampX + 1.25, 6.08, lampZ);
  add(head);
  if (on) {
    const glow = new Mesh(own(new CircleGeometry(5.5, 32)), own(new MeshBasicMaterial({ map: own(glowTexture()), transparent: true, depthWrite: false, toneMapped: false })));
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(lampX + 1.25, 0.03, lampZ);
    glow.renderOrder = 2;
    add(glow);
  }

  return {
    group,
    dispose: () => {
      for (const o of owned) o.dispose();
    },
  };
}
