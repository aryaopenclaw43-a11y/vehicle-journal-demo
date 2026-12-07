"use client";

import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";

import { motionAllowed } from "@/lib/motion-pref";

const NUM = /\d[\d,]*(?:\.\d+)?/;

function parse(text: string) {
  const m = NUM.exec(text);
  if (!m) return null;
  const raw = m[0];
  const decimals = raw.includes(".") ? raw.split(".")[1].length : 0;
  return { pre: text.slice(0, m.index), post: text.slice(m.index + raw.length), n: Number(raw.replace(/,/g, "")), decimals, group: raw.includes(",") };
}
const fmt = (v: number, decimals: number, group: boolean) =>
  v.toLocaleString("en-CA", { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: group });

/**
 * A headline number that counts up from 0 over 1.2 s the first time it scrolls into view. When a live value changes
 * afterwards, the digits roll to the new value over 300 ms. Server-rendered text is already the final value, and
 * refreshing the page data never replays the count-up. Non-numeric values and reduced motion show as they are.
 */
export function CountUp({ children }: { children: ReactNode }) {
  const text = typeof children === "string" ? children : null;
  const [shown, setShown] = useState<string | null>(null);
  const root = useRef<HTMLSpanElement>(null);
  const started = useRef(false);
  const current = useRef(0);
  const raf = useRef(0);

  const run = useEffectEvent((to: number, from: number, ms: number, p: NonNullable<ReturnType<typeof parse>>) => {
    cancelAnimationFrame(raf.current);
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      const eased = 1 - (1 - k) ** 3;
      current.current = from + (to - from) * eased;
      setShown(`${p.pre}${fmt(current.current, p.decimals, p.group)}${p.post}`);
      if (k < 1) raf.current = requestAnimationFrame(step);
      else setShown(null);
    };
    raf.current = requestAnimationFrame(step);
  });

  // First view: count up from zero using the value from the mounting render.
  const initialText = useRef(text);
  useEffect(() => {
    const p = initialText.current ? parse(initialText.current) : null;
    // L1: on Home the numbers count up only during the welcome moment (first load of a session), and quicker.
    const onHome = window.location.pathname === "/";
    const welcome = document.documentElement.dataset.welcome === "1";
    if (!p || !root.current || !motionAllowed() || (onHome && !welcome)) {
      if (p) current.current = p.n;
      started.current = true;
      return;
    }
    const el = root.current;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || started.current) return;
        started.current = true;
        io.disconnect();
        run(p.n, 0, onHome ? 500 : 1200, p);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf.current);
    };
  }, []);

  // Later changes: roll to the new value.
  const last = useRef(text);
  useEffect(() => {
    if (text === last.current) return;
    last.current = text;
    const p = text ? parse(text) : null;
    if (!p || !started.current) return;
    if (!motionAllowed()) {
      current.current = p.n;
      return;
    }
    run(p.n, current.current, 300, p);
  }, [text]);

  return (
    <span ref={root} className="tabular-nums">
      {shown ?? children}
    </span>
  );
}
