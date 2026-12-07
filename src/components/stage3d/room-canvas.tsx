"use client";
"use no memo";

// R3F mutates three.js objects by reference, which the React Compiler cannot model: this file opts out of it (work order 9, A0).

import { useEffect, useMemo, useRef } from "react";

import { Canvas, useThree } from "@react-three/fiber";
import { CameraControls, Environment, Lightformer, useGLTF } from "@react-three/drei";
import type CameraControlsImpl from "camera-controls";
import { Color, type Group, type Mesh, type MeshStandardMaterial, type Object3D, Vector3 } from "three";

/**
 * The shared 3D stage (work order 9, A2). One canvas that draws only when something changes, loads a room `.glb` with no Draco and
 * no WebAssembly, picks objects by their own mesh, glides between named viewpoints (empty `view_` nodes) and reports a lost
 * graphics context so the page can fall back to the picture. It knows nothing about any room: ids come from the room's manifest.
 */
export type StageCmd = { name: "turn-left" | "turn-right" | "look-up" | "look-down" | "forward" | "back" | "left" | "right" | "zoom-in" | "zoom-out"; tick: number };
export type StageNode = { id: string; kind: "shell" | "object" | "part" | "view" | "anchor"; label?: string; key?: string; fov?: number };

const CHAMPAGNE = new Color("#d9bf8c");

/** The clickable id of whatever was hit: the nearest ancestor named obj_ or part_. */
function pickId(o: Object3D | null): string | null {
  for (let n: Object3D | null = o; n; n = n.parent) if (/^(obj_|part_)/.test(n.name)) return n.name;
  return null;
}

type RoomProps = { url: string; attach?: { url: string; slot: string }; selected: string | null; hovered: string | null; onSelect: (id: string) => void; onHover: (id: string | null) => void; motion: boolean; viewId: string | null; viewTick: number; viewFov?: number; cmd: StageCmd | null };

function Room({ url, attach, selected, hovered, onSelect, onHover, motion, viewId, viewTick, viewFov, cmd }: RoomProps) {
  // useGLTF(path, useDraco = false, useMeshopt = false): both would fetch or inline WebAssembly decoders, which this build avoids.
  const gltf = useGLTF(url, false, false);
  const scene = gltf.scene as Group;
  // A second file (the car) is attached at a named slot node in the room. Without one, the same cached room file is read and ignored.
  const extra = useGLTF(attach?.url ?? url, false, false);
  useMemo(() => {
    if (!attach) return;
    const slot = scene.getObjectByName(attach.slot);
    const piece = (extra.scene as Group).clone(true);
    if (slot && !slot.getObjectByName(piece.name || "obj_car")) slot.add(piece);
  }, [attach, extra, scene]);
  const controls = useRef<CameraControlsImpl>(null);
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  const originals = useRef(new Map<Mesh, { mat: MeshStandardMaterial; emissive: Color; intensity: number }>());

  // Each mesh gets its own material once, so highlighting one object never tints another.
  useEffect(() => {
    scene.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh && !originals.current.has(m)) {
        const mat = (m.material as MeshStandardMaterial).clone();
        // The generated car arrives fully matte; a little sheen lets the room's reflections show on the paint.
        if (pickId(m) === "obj_car" && !mat.name.startsWith("hl_")) {
          mat.roughness = 0.5;
          mat.metalness = 0.18;
        }
        // The parts of the walls, floor and ceiling the photo does not cover glow in the photo's own average colours (measured from the picture, linear),
        // so the join with the photographed area does not show; the texture only adds a little lit detail. A stand-in for baked light.
        const GLOW: Record<string, [number, number, number]> = { wall: [0.065, 0.037, 0.021], floor: [0.067, 0.036, 0.018], ceiling: [0.033, 0.018, 0.009] };
        const glow = GLOW[mat.name];
        if (glow) {
          mat.emissive.setRGB(glow[0], glow[1], glow[2]);
          mat.emissiveMap = null;
          mat.emissiveIntensity = 1;
          mat.color.multiplyScalar(mat.name === "floor" ? 0.12 : 0.22);
        }
        m.material = mat;
        originals.current.set(m, { mat, emissive: mat.emissive.clone(), intensity: mat.emissiveIntensity });
      }
    });
  }, [scene]);

  // Selected or hovered objects glow champagne.
  // biome-ignore lint/correctness/useExhaustiveDependencies: replacing the scene rebuilds the highlight material cache.
  useEffect(() => {
    for (const [mesh, o] of originals.current) {
      const id = pickId(mesh);
      const on = id != null && (id === selected || id === hovered);
      o.mat.emissive.copy(on ? CHAMPAGNE : o.emissive);
      o.mat.emissiveIntensity = on ? (id === selected ? 0.55 : 0.3) : o.intensity;
    }
    invalidate();
  }, [selected, hovered, invalidate, scene]);

  const tmp = useMemo(() => ({ p: new Vector3(), d: new Vector3() }), []);
  // Glide to a viewpoint: its position, looking along its own -Z. With motion off it is a cut.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new viewpoint request can revisit the same named camera.
  useEffect(() => {
    const c = controls.current;
    const node = viewId ? scene.getObjectByName(viewId) : null;
    if (!c || !node) return;
    node.updateWorldMatrix(true, false);
    node.getWorldPosition(tmp.p);
    node.getWorldDirection(tmp.d); // +Z of the node; forward is the opposite
    tmp.d.multiplyScalar(-1);
    void c.setLookAt(tmp.p.x, tmp.p.y, tmp.p.z, tmp.p.x + tmp.d.x * 2.5, tmp.p.y + tmp.d.y * 2.5, tmp.p.z + tmp.d.z * 2.5, motion);
    // A viewpoint may carry its own field of view (the door view uses the picture's own, so it frames exactly what the photo shows).
    const cam = camera as { fov?: number; updateProjectionMatrix?: () => void };
    if (cam.fov != null) {
      cam.fov = viewFov ?? 70;
      cam.updateProjectionMatrix?.();
      invalidate();
    }
  }, [viewId, viewTick, viewFov, scene, motion, tmp, camera, invalidate]);

  // Keyboard movement, sent by the page as a command: turn, look, walk forward or back, strafe, zoom. Each is one short glide.
  useEffect(() => {
    const c = controls.current;
    if (!c || !cmd) return;
    const m = motion;
    switch (cmd.name) {
      case "turn-left": void c.rotate(-0.3, 0, m); break;
      case "turn-right": void c.rotate(0.3, 0, m); break;
      case "look-up": void c.rotate(0, -0.15, m); break;
      case "look-down": void c.rotate(0, 0.15, m); break;
      case "forward": void c.forward(0.6, m); break;
      case "back": void c.forward(-0.6, m); break;
      case "left": void c.truck(-0.5, 0, m); break;
      case "right": void c.truck(0.5, 0, m); break;
      case "zoom-in": void c.dolly(0.6, m); break;
      case "zoom-out": void c.dolly(-0.6, m); break;
    }
  }, [cmd, motion]);

  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: this is a three.js object, not a DOM element; the page offers the same choices in a keyboard-reachable list */}
      <primitive
        object={scene}
        onPointerOver={(e: { stopPropagation: () => void; object: Object3D }) => {
          const id = pickId(e.object);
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
          const id = pickId(e.object);
          if (id) {
            e.stopPropagation();
            onSelect(id);
          }
        }}
      />
      <CameraControls ref={controls} makeDefault smoothTime={motion ? 0.35 : 0.001} draggingSmoothTime={0.12} minDistance={0.4} maxDistance={9} />
    </>
  );
}

export type RoomCanvasProps = {
  url: string;
  attach?: { url: string; slot: string };
  selected: string | null;
  hovered: string | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  motion: boolean;
  viewId: string | null;
  viewTick: number;
  viewFov?: number;
  cmd: StageCmd | null;
  onLost: () => void;
};

export default function RoomCanvas({ onLost, ...room }: RoomCanvasProps) {
  const lost = useRef(onLost);
  lost.current = onLost;
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 1.5]}
      camera={{ position: [0, 1.6, 3.2], fov: 70, near: 0.05, far: 40 }}
      gl={{ antialias: true, powerPreference: "high-performance", toneMappingExposure: 0.95 }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          lost.current();
        });
      }}
      aria-label="3D room"
    >
      <color attach="background" args={["#0b0c0f"]} />
      {/* Two lights, no real-time shadows (work order 9, A1). Dim and warm, to match the night garage; the baked light replaces this later. */}
      {/* Reflections come from lights shaped like the real ones (ceiling strips, the high window, a warm floor bounce), drawn once into a small
          environment on this page. Nothing is downloaded (work order 9, rule 5). */}
      <Environment resolution={256} frames={1} environmentIntensity={0.8}>
        <Lightformer form="rect" intensity={3.5} color="#ffe6c4" position={[-2.7, 2.9, -2.4]} rotation-x={Math.PI / 2} scale={[1.0, 0.1, 1]} />
        <Lightformer form="rect" intensity={3.5} color="#ffe6c4" position={[-0.35, 2.9, -2.4]} rotation-x={Math.PI / 2} scale={[1.0, 0.1, 1]} />
        <Lightformer form="rect" intensity={3.5} color="#ffe6c4" position={[2.0, 2.9, -2.4]} rotation-x={Math.PI / 2} scale={[1.0, 0.1, 1]} />
        <Lightformer form="rect" intensity={0.7} color="#2b3d62" position={[-0.4, 2.5, -3.6]} scale={[4.7, 0.6, 1]} />
        <Lightformer form="rect" intensity={0.35} color="#5a4c3d" position={[0, 0.05, 0]} rotation-x={-Math.PI / 2} scale={[6, 7, 1]} />
        <Lightformer form="rect" intensity={1.0} color="#ffd9a8" position={[2.45, 0.9, -0.6]} rotation-x={-Math.PI / 2} scale={[0.8, 1.5, 1]} />
      </Environment>
      <hemisphereLight args={["#9ea3b0", "#1c1812", 0.8]} />
      <directionalLight position={[1.5, 3.5, 2.5]} intensity={1.0} color="#ffe9cc" />
      <Room {...room} />
    </Canvas>
  );
}
