"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { motionAllowed } from "@/lib/motion-pref";

/** Reveals its content the first time it scrolls into view. With reduced motion, or "Background motion" off, it just shows. */
export function Reveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || !motionAllowed()) return;
    setShown(false);
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setShown(true), io.disconnect()), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} style={{ opacity: shown ? 1 : 0, transform: shown ? "none" : "translateY(24px)", transition: "opacity 600ms var(--ease-out), transform 600ms var(--ease-out)" }}>
      {children}
    </div>
  );
}
