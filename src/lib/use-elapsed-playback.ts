"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

type PlaybackOptions = {
  running: boolean;
  end: number;
  rate: number;
  onFinish: () => void;
  advance?: (position: number, elapsed: number, rate: number) => number;
};

const linear = (position: number, elapsed: number, rate: number) => position + elapsed * rate;

export function useElapsedPlayback({ running, end, rate, onFinish, advance = linear }: PlaybackOptions) {
  const anchor = useRef({ position: 0, time: null as number | null, end, rate, advance });
  const revision = useRef(0);
  const [position, setPosition] = useState(0);
  const finish = useEffectEvent(onFinish);

  const readTime = useCallback((stamp = performance.now()) => {
    const current = anchor.current;
    if (current.time == null) return current.position;
    const elapsed = Math.max(0, stamp - current.time) / 1000;
    return Math.min(current.end, current.advance(current.position, elapsed, current.rate));
  }, []);

  const seek = useCallback((seconds: number) => {
    const current = anchor.current;
    current.position = Math.max(0, seconds);
    if (current.time != null) current.time = performance.now();
    revision.current += 1;
    setPosition(current.position);
  }, []);

  const readRevision = useCallback(() => revision.current, []);

  useEffect(() => {
    const current = anchor.current;
    current.end = end;
    current.position = Math.min(current.position, end);
    current.rate = rate;
    current.advance = advance;
    setPosition(current.position);
    if (!running || end <= 0) return;

    let timer: number | undefined;
    const freeze = () => {
      current.position = readTime();
      current.time = null;
      window.clearInterval(timer);
    };
    const tick = () => {
      const next = readTime();
      setPosition(next);
      if (next < end) return;
      freeze();
      finish();
    };
    const sync = () => {
      freeze();
      setPosition(current.position);
      if (document.hidden || current.position >= end) return;
      current.time = performance.now();
      timer = window.setInterval(tick, 250);
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      freeze();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [advance, end, rate, readTime, running]);

  return { position, seek, readTime, readRevision };
}
