"use client";

import { type ReactNode, useRef } from "react";

import { useMotionAllowed } from "@/lib/motion-pref";

/**
 * DepthPicture (work order 7, B1): a picture view that leans a few degrees toward the pointer, so a flat photograph feels like a room behind glass. The picture and its
 * tappable shapes lean together, so they never drift apart. Mouse only (a finger tap must not tilt), and not at all with motion off. It is not a layered picture:
 * the pictures are single images, so this is a tilt, not a parallax between layers.
 */
export function DepthPicture({ children, max = 2.2 }: { children: ReactNode; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const motion = useMotionAllowed();
  const lean = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || !motion || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width - 0.5) * 2;
    const y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    el.style.transform = `perspective(1400px) rotateY(${(x * max).toFixed(2)}deg) rotateX(${(-y * max).toFixed(2)}deg)`;
  };
  const rest = () => {
    if (ref.current) ref.current.style.transform = "";
  };
  return (
    <div ref={ref} onPointerMove={lean} onPointerLeave={rest} style={{ transition: "transform 200ms ease-out", willChange: motion ? "transform" : undefined }}>
      {children}
    </div>
  );
}
