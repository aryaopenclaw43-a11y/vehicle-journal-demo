"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";

export function FirstSceneFrame({ onReady }: { onReady?: () => void }) {
  const reported = useRef(false);
  useFrame(({ gl, invalidate }) => {
    if (reported.current || !onReady) return;
    if (gl.info.render.triangles === 0) {
      invalidate();
      return;
    }
    reported.current = true;
    onReady();
  });
  return null;
}
