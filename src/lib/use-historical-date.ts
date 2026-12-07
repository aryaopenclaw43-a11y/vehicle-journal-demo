"use client";

import { useEffect, useState } from "react";

import { type HistoricalDateResult, parseHistoricalDate } from "./historical-date";
import { useDiscreet } from "./motion-pref";

export function useHistoricalDate(input: string, enabled = true): HistoricalDateResult | { message: string; pending: true } | null {
  const words = input.trim();
  const discreet = useDiscreet();
  const supported = words.length <= 100 && Boolean(parseHistoricalDate(words));
  const [settled, setSettled] = useState<{ words: string; result: HistoricalDateResult }>();

  useEffect(() => {
    if (!enabled || !supported || discreet) return;
    const request = new AbortController();
    const finish = (result: HistoricalDateResult) => {
      if (!request.signal.aborted) setSettled({ words, result });
    };
    const timer = window.setTimeout(() => {
      void fetch(`/api/historical-date?${new URLSearchParams({ words })}`, { signal: request.signal })
        .then((response) => response.json() as Promise<HistoricalDateResult>)
        .then(finish)
        .catch(() => finish({ message: "Recorded dates are unavailable right now. Try again later." }));
    }, 240);
    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [discreet, enabled, supported, words]);

  if (!enabled || !supported) return null;
  if (discreet) return { message: "Recorded date lookups are hidden in Privacy and Demo." };
  return settled?.words === words ? settled.result : { message: "Looking up the recorded date…", pending: true };
}
