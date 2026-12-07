"use client";

import type { ReactNode } from "react";

import { motion, useMotionValue, useSpring, useTransform } from "motion/react";

import { motionAllowed } from "@/lib/motion-pref";

const MAX = 2; // degrees on each axis

/**
 * Tilts toward the mouse, at most 2° on each axis, on a soft spring, with a faint specular highlight that moves opposite
 * the tilt. Flat again when the pointer leaves. Mouse only: touch, reduced motion and "Background motion" off stay flat.
 */
export function TiltCard({ children, className }: { children: ReactNode; className?: string }) {
  const spring = { stiffness: 180, damping: 24 };
  const rx = useSpring(useMotionValue(0), spring);
  const ry = useSpring(useMotionValue(0), spring);
  const px = useTransform(ry, [-MAX, MAX], [80, 20]);
  const py = useTransform(rx, [-MAX, MAX], [20, 80]);
  const light = useTransform([px, py], ([x, y]) => `radial-gradient(260px circle at ${x}% ${y}%, rgb(255 255 255 / 0.07), transparent 60%)`);
  const glow = useSpring(useMotionValue(0), spring);

  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || !motionAllowed()) return;
    const r = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
    ry.set(Math.max(-1, Math.min(1, nx)) * MAX);
    rx.set(-Math.max(-1, Math.min(1, ny)) * MAX);
    glow.set(1);
  }
  function leave() {
    rx.set(0);
    ry.set(0);
    glow.set(0);
  }

  return (
    <motion.div onPointerMove={move} onPointerLeave={leave} style={{ rotateX: rx, rotateY: ry, transformPerspective: 900 }} className={`relative ${className ?? ""}`} data-tilt-own>
      {children}
      <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[28px]" style={{ background: light, opacity: glow }} />
    </motion.div>
  );
}
