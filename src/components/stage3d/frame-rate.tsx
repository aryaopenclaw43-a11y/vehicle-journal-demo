"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";

/** Show the rendered frame rate only during a device check. */
export function FrameRate() {
  const { gl, invalidate, frameloop } = useThree();
  const label = useRef<HTMLDivElement | null>(null);
  const sample = useRef({ start: 0, frames: 0 });

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("fps") !== "1") return;
    const output = document.createElement("div");
    output.className = "pointer-events-none absolute top-2 left-2 z-20 rounded-lg bg-black/65 px-2 py-1 font-mono text-xs font-semibold text-white";
    output.dataset.frameRate = "";
    output.textContent = "fps …";
    gl.domElement.parentElement?.appendChild(output);
    label.current = output;
    sample.current = { start: performance.now(), frames: 0 };
    invalidate();
    return () => {
      label.current = null;
      output.remove();
    };
  }, [gl, invalidate]);

  useFrame(() => {
    if (!label.current) return;
    const now = performance.now();
    const elapsed = now - sample.current.start;
    sample.current.frames++;
    if (elapsed >= 1_000) {
      label.current.textContent = `${Math.round((sample.current.frames * 1_000) / elapsed)} fps`;
      sample.current = { start: now, frames: 0 };
    }
    if (frameloop === "demand") invalidate();
  });

  return null;
}
