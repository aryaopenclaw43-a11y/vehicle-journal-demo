"use client";
"use no memo";

// R3F mutates three.js objects by reference, which the React Compiler cannot model: this file opts out of it (work order 9).

import { useEffect, useMemo, useRef } from "react";

import { threeDpr } from "@/lib/three-pref";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, useGLTF } from "@react-three/drei";
import { type Group, type Mesh, type MeshStandardMaterial, Vector3 } from "three";

/**
 * The turntable (work order 9, E2): the car alone on a dark floor, turning slowly. Drag or the arrow keys turn it by hand (the slow turn waits a few seconds, then
 * carries on). In `drift` mode (the kiosk face) the camera also slides between a few viewpoints, never staying on one for long. The car is the same file the garage
 * uses, tinted to the owner's real paint (a dark glossy charcoal). With motion off it does not turn by itself; it can still be turned by hand.
 */
export type TurntableProps = {
  url: string;
  motion: boolean;
  drift: boolean;
  /** extra turns requested by buttons: +1 turn right a step, -1 left */
  nudge: { dir: number; tick: number } | null;
  /** open the four doors (the rebuilt car has hinged doors) */
  doors?: boolean;
};

// Viewpoints the drift mode slides between: [camera x, y, z, look-at y]
const POSES: [number, number, number, number][] = [
  [0, 1.5, 7.2, 0.7],
  [3.2, 1.0, 5.6, 0.6],
  [-2.8, 2.4, 6.4, 0.5],
  [0.6, 0.55, 4.4, 0.55],
];

function Car({ url, motion, drift, nudge, doors }: TurntableProps) {
  const gltf = useGLTF(url, false, false);
  const scene = gltf.scene as Group;
  const spin = useRef<Group>(null);
  const { camera, gl, invalidate } = useThree();
  const S = useRef({ yaw: -0.5, hold: 0, pose: 0, t: 0, keys: new Set<string>(), look: new Vector3(0, 0.7, 0) });

  // The owner's paint: a dark glossy charcoal, clear-coated (checked against the owner's photos).
  useEffect(() => {
    scene.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || (m.material as MeshStandardMaterial).userData.tinted) return;
      const mat = (m.material as MeshStandardMaterial).clone();
      if (mat.name.startsWith("hl_")) {
        // The rebuilt car's own materials are authored in Blender (clear-coated charcoal paint, glass, lights, matte aero wheels); keep them.
      } else if (m.name.startsWith("car_wheel")) {
        // Matte dark aero wheels, like the owner's.
        mat.color.setRGB(0.3, 0.3, 0.32);
        mat.roughness = 0.62;
        mat.metalness = 0.35;
      } else {
        mat.color.setRGB(0.5, 0.52, 0.57);
        mat.roughness = 0.3;
        mat.metalness = 0.45;
      }
      mat.userData.tinted = true;
      m.material = mat;
    });
    invalidate();
  }, [scene, invalidate]);

  // The four hinged doors swing open and shut (they snap with motion off).
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = doors ? 1 : 0;
    for (const name of ["car_door_fl", "car_door_fr", "car_door_rl", "car_door_rr"]) {
      const d = scene.getObjectByName(name);
      if (!d) continue;
      const cur = (d.userData.open as number | undefined) ?? 0;
      const next = !motion ? t : cur + Math.sign(t - cur) * Math.min(Math.abs(t - cur), dt / 0.8);
      if (next !== cur) {
        d.userData.open = next;
        d.rotation.y = (name.endsWith("l") ? 1 : -1) * (next * next * (3 - 2 * next)) * 0.96;
        invalidate();
      }
    }
  });

  useEffect(() => {
    if (nudge) {
      S.current.yaw += nudge.dir * 0.4;
      S.current.hold = 4;
      invalidate();
    }
  }, [nudge, invalidate]);

  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = "pan-y";
    let drag: { x: number; id: number } | null = null;
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, id: e.pointerId };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      S.current.yaw += (e.clientX - drag.x) * 0.008;
      S.current.hold = 4;
      drag.x = e.clientX;
      invalidate();
    };
    const up = () => (drag = null);
    const key = (e: KeyboardEvent, on: boolean) => {
      if (e.target instanceof Element && e.target.closest("input, textarea, select")) return;
      if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
        if (on) S.current.keys.add(e.code);
        else S.current.keys.delete(e.code);
        if (on) e.preventDefault();
        invalidate();
      }
    };
    const kd = (e: KeyboardEvent) => key(e, true);
    const ku = (e: KeyboardEvent) => key(e, false);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    window.addEventListener("keydown", kd, true);
    window.addEventListener("keyup", ku, true);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", kd, true);
      window.removeEventListener("keyup", ku, true);
    };
  }, [gl, invalidate]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const s = S.current;
    const k = s.keys;
    if (k.size) {
      s.yaw += ((k.has("ArrowRight") ? 1 : 0) - (k.has("ArrowLeft") ? 1 : 0)) * 1.6 * dt;
      s.hold = 4;
    }
    if (s.hold > 0) s.hold -= dt;
    else if (motion) s.yaw += dt * 0.28; // about 22 seconds a turn
    if (spin.current) spin.current.rotation.y = s.yaw;
    if (drift && motion) {
      s.t += dt;
      if (s.t > 14) {
        s.t = 0;
        s.pose = (s.pose + 1) % POSES.length;
      }
    }
    const p = POSES[drift ? s.pose : 0];
    const a = 1 - Math.exp(-0.9 * dt);
    camera.position.x += (p[0] - camera.position.x) * a;
    camera.position.y += (p[1] - camera.position.y) * a;
    camera.position.z += (p[2] - camera.position.z) * a;
    s.look.y += (p[3] - s.look.y) * a;
    camera.lookAt(s.look);
  });

  return (
    <group ref={spin}>
      <primitive object={scene} />
    </group>
  );
}

export default function TurntableCanvas({ onLost, ...p }: TurntableProps & { onLost: () => void }) {
  const lost = useRef(onLost);
  lost.current = onLost;
  const floor = useMemo(() => ({ r: 4.2 }), []);
  return (
    <Canvas
      frameloop="always"
      dpr={threeDpr()}
      camera={{ position: [0, 1.5, 7.2], fov: 42, near: 0.1, far: 60 }}
      gl={{ antialias: true, powerPreference: "high-performance", toneMappingExposure: 1.05 }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          lost.current();
        });
      }}
      aria-label="The car on a turntable. Drag, or use the left and right arrow keys, to turn it."
    >
      <color attach="background" args={["#07080b"]} />
      <fog attach="fog" args={["#07080b", 9, 22]} />
      <Environment resolution={256} frames={1} environmentIntensity={1.1}>
        <Lightformer form="rect" intensity={3.2} color="#ffffff" position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[7, 3, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#cfd9ff" position={[-6, 2, 1]} rotation-y={Math.PI / 2} scale={[5, 1.5, 1]} />
        <Lightformer form="rect" intensity={1.4} color="#ffe2b8" position={[6, 1.6, -2]} rotation-y={-Math.PI / 2} scale={[5, 1.5, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#ffffff" position={[0, 0.1, 0]} rotation-x={-Math.PI / 2} scale={[8, 8, 1]} />
      </Environment>
      <hemisphereLight args={["#aeb6c8", "#15130f", 0.7]} />
      <directionalLight position={[3, 5, 4]} intensity={1.1} color="#fff1dc" />
      {/* A dark floor with a soft pool of light under the car */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.005, 0]}>
        <circleGeometry args={[floor.r, 64]} />
        <meshStandardMaterial color="#0c0d10" roughness={0.55} metalness={0.4} envMapIntensity={0.7} />
      </mesh>
      <Car {...p} />
    </Canvas>
  );
}
