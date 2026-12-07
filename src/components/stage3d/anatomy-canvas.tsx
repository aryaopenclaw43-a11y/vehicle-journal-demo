"use client";

import { FirstSceneFrame } from "./first-scene-frame";
"use no memo";

// R3F mutates three.js objects by reference, which the React Compiler cannot model: this file opts out of it (work order 9).

import { useEffect, useMemo, useRef } from "react";

import { threeDpr } from "@/lib/three-pref";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { CameraControls, Environment, Lightformer, useGLTF } from "@react-three/drei";
import { Color, type Group, type Mesh, type MeshStandardMaterial, type Object3D, Vector3 } from "three";

import { FrameRate } from "./frame-rate";

/**
 * The Anatomy stage (work order 9, C2). One museum model whose parts are separate nodes named part_<id>. `factor` (0 assembled, 1 exploded) slides every
 * part along its own straight line (`explode`, metres, from the manifest), so assembled and exploded are the same nodes and always line up. Parts of the
 * chosen system stay solid and the rest turn to faint glass. Picking, hover and selection use the part's own mesh. Draws only when something changes.
 */
export type AnatomyNode = { id: string; system: string; explode: [number, number, number] };

const CHAMPAGNE = new Color("#d9bf8c");
/** The colour of the flow in each system (energy gold, coolant blue, signals green...), a shimmer that runs along the parts in order. */
const FLOW: Record<string, string> = { power: "#ffd24a", drive: "#ff8c42", thermal: "#4fb3ff", electronics: "#5cff9d", lights: "#fff1b0", chassis: "#b8c0d0", body: "#cfd8ff", cabin: "#d9bf8c" };
const flowColor = (system: string | null) => new Color((system && Object.entries(FLOW).find(([k]) => system.startsWith(k))?.[1]) || "#d9bf8c");

function pickId(o: Object3D | null): string | null {
  for (let n: Object3D | null = o; n; n = n.parent) if (n.name.startsWith("part_")) return n.name;
  return null;
}

type Props = {
  url: string;
  nodes: AnatomyNode[];
  factor: number;
  system: string | null;
  selected: string | null;
  hovered: string | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  motion: boolean;
  home: number;
};

function Model({ url, nodes, factor, system, selected, hovered, onSelect, onHover, motion, home }: Props) {
  const gltf = useGLTF(url, false, false);
  const scene = gltf.scene as Group;
  const invalidate = useThree((s) => s.invalidate);
  const controls = useRef<CameraControls>(null);
  const base = useRef(new Map<string, Vector3>());
  const mats = useRef(new Map<Mesh, { mat: MeshStandardMaterial; emissive: Color; intensity: number; opacity: number; transparent: boolean }>());
  const byId = useMemo(() => new Map(nodes.map((n) => [`part_${n.id}`, n])), [nodes]);

  // Each mesh gets its own material once, so highlighting or fading one part never touches another.
  useEffect(() => {
    scene.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh && !mats.current.has(m)) {
        const mat = (m.material as MeshStandardMaterial).clone();
        m.material = mat;
        mats.current.set(m, { mat, emissive: mat.emissive.clone(), intensity: mat.emissiveIntensity, opacity: mat.opacity, transparent: mat.transparent });
      }
    });
    for (const n of nodes) {
      const o = scene.getObjectByName(`part_${n.id}`);
      if (o && !base.current.has(o.name)) base.current.set(o.name, o.position.clone());
    }
  }, [scene, nodes]);

  // Slide every part along its own line.
  // biome-ignore lint/correctness/useExhaustiveDependencies: loading a new parts manifest refreshes the positions registered by the preceding effect.
  useEffect(() => {
    for (const [name, b] of base.current) {
      const n = byId.get(name);
      const o = scene.getObjectByName(name);
      if (!n || !o) continue;
      o.position.set(b.x + n.explode[0] * factor, b.y + n.explode[1] * factor, b.z + n.explode[2] * factor);
    }
    invalidate();
  }, [factor, scene, byId, invalidate, nodes]);

  // Glow for the selected and hovered part; faint glass for parts outside the chosen system.
  // biome-ignore lint/correctness/useExhaustiveDependencies: replacing the scene rebuilds the mesh material cache.
  useEffect(() => {
    for (const [mesh, o] of mats.current) {
      const id = pickId(mesh);
      const on = id != null && (id === selected || id === hovered);
      o.mat.emissive.copy(on ? CHAMPAGNE : o.emissive);
      o.mat.emissiveIntensity = on ? (id === selected ? 0.6 : 0.32) : o.intensity;
      const dim = system != null && id != null && byId.get(id)?.system !== system && id !== selected;
      o.mat.transparent = dim || o.transparent;
      o.mat.opacity = dim ? 0.1 : o.opacity;
      o.mat.depthWrite = !dim;
    }
    invalidate();
  }, [selected, hovered, system, byId, invalidate, scene]);

  // System flow: while a system is chosen (and motion is on), its parts pulse one after another from front to back, like energy or coolant moving through it.
  const flow = useRef<{ mesh: Mesh; phase: number }[]>([]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: recompute world positions after a scene or explosion change.
  useEffect(() => {
    if (!system) {
      flow.current = [];
      return;
    }
    const list: { mesh: Mesh; phase: number }[] = [];
    const worldPosition = new Vector3();
    for (const [mesh] of mats.current) {
      const id = pickId(mesh);
      if (!id || byId.get(id)?.system !== system) continue;
      mesh.getWorldPosition(worldPosition);
      list.push({ mesh, phase: worldPosition.z * 0.9 });
    }
    flow.current = list;
  }, [system, byId, scene, factor]);
  const color = useMemo(() => flowColor(system), [system]);
  useFrame(({ clock }) => {
    if (!motion || !system || !flow.current.length) return;
    const t = clock.elapsedTime * 1.6;
    for (const f of flow.current) {
      const o = mats.current.get(f.mesh);
      if (!o || (selected && pickId(f.mesh) === selected)) continue;
      const k = Math.max(0, Math.sin(t - f.phase));
      o.mat.emissive.copy(o.emissive).lerp(color, k * 0.85);
      o.mat.emissiveIntensity = o.intensity + k * 0.7;
    }
    invalidate();
  });

  // The home view: the car from the front left, a little above. A cut with motion off.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each reset request visits the same camera position again.
  useEffect(() => {
    void controls.current?.setLookAt(-8.0, 4.4, -9.0, 0, 0.5, 0, motion);
  }, [home, motion]);

  function pickVisiblePart(object: Object3D) {
    const id = pickId(object);
    if (!id) return null;
    return !system || id === selected || byId.get(id)?.system === system ? id : null;
  }

  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: this is a three.js object, not a DOM element; the page offers the same choices in a keyboard-reachable list */}
      <primitive
        object={scene}
        onPointerOver={(e: { stopPropagation: () => void; object: Object3D }) => {
          const id = pickVisiblePart(e.object);
          if (id) {
            e.stopPropagation();
            onHover(id);
            document.body.style.cursor = "pointer";
          }
        }}
        onPointerOut={() => {
          onHover(null);
          document.body.style.cursor = "";
        }}
        onClick={(e: { stopPropagation: () => void; object: Object3D }) => {
          const id = pickVisiblePart(e.object);
          if (id) {
            e.stopPropagation();
            onSelect(id);
          }
        }}
      />
      <CameraControls ref={controls} makeDefault smoothTime={motion ? 0.35 : 0.001} draggingSmoothTime={0.12} minDistance={1.5} maxDistance={22} />
    </>
  );
}

export default function AnatomyCanvas({ onLost, onReady, ...p }: Props & { onLost: () => void; onReady?: () => void }) {
  const lost = useRef(onLost);
  lost.current = onLost;
  return (
    <Canvas
      frameloop="demand"
      dpr={threeDpr()}
      camera={{ position: [-8.0, 4.4, -9.0], fov: 38, near: 0.05, far: 60 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          lost.current();
        });
      }}
      aria-label="The car taken apart, in 3D"
    >
      <FrameRate />
      <color attach="background" args={["#0b0c0f"]} />
      <Environment resolution={256} frames={1} environmentIntensity={1.4}>
        <Lightformer form="rect" intensity={3} color="#ffffff" position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[8, 4, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#cfd8ff" position={[-6, 2, 0]} rotation-y={Math.PI / 2} scale={[6, 2, 1]} />
        <Lightformer form="rect" intensity={1.0} color="#ffe6c4" position={[6, 1.5, 2]} rotation-y={-Math.PI / 2} scale={[6, 2, 1]} />
      </Environment>
      <hemisphereLight args={["#aab0c0", "#2a2620", 1.2]} />
      <directionalLight position={[3, 6, -4]} intensity={1.8} color="#fff1dc" />
      <Model {...p} />
      <FirstSceneFrame onReady={onReady} />
    </Canvas>
  );
}
