"use client";

import { createContext, type ReactNode, useContext, useEffect, useState } from "react";

import type { LiveSnapshot } from "@/server/live-types";

export type FeedMode = "connecting" | "live" | "polling" | "offline";
type LiveState = { snap: LiveSnapshot | null; mode: FeedMode };

const LiveContext = createContext<LiveState>({ snap: null, mode: "connecting" });

const POLL_MS = 30_000;

// One connection for the whole app: Server-Sent Events first, 30-second polling if that fails.
export function LiveProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LiveState>({ snap: null, mode: "connecting" });

  useEffect(() => {
    let poll: number | undefined;
    let closed = false;

    const stopPolling = () => {
      if (poll !== undefined) window.clearInterval(poll);
      poll = undefined;
    };
    const pollOnce = async () => {
      try {
        const r = await fetch("/api/live/now", { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const snap = (await r.json()) as LiveSnapshot;
        if (!closed) setState((s) => (s.mode === "live" ? s : { snap, mode: "polling" }));
      } catch {
        if (!closed) setState((s) => (s.mode === "live" ? s : { ...s, mode: "offline" }));
      }
    };
    const startPolling = () => {
      if (poll !== undefined) return;
      void pollOnce();
      poll = window.setInterval(pollOnce, POLL_MS);
    };

    const es = new EventSource("/api/live");
    es.addEventListener("snapshot", (e) => {
      stopPolling();
      setState({ snap: JSON.parse((e as MessageEvent).data), mode: "live" });
    });
    es.addEventListener("update", (e) => {
      const u = JSON.parse((e as MessageEvent).data) as { key: string; value: string; at: string };
      setState((s) =>
        s.snap
          ? {
              mode: "live",
              snap: { ...s.snap, lastMessageAt: u.at, values: { ...s.snap.values, [u.key]: { value: u.value, at: u.at } } },
            }
          : s,
      );
    });
    es.addEventListener("status", (e) => {
      const { connected } = JSON.parse((e as MessageEvent).data) as { connected: boolean };
      setState((s) => (s.snap ? { ...s, snap: { ...s.snap, connected } } : s));
    });
    // EventSource retries by itself; meanwhile keep the numbers fresh by polling.
    es.onerror = () => {
      setState((s) => (s.mode === "live" ? { ...s, mode: "connecting" } : s));
      startPolling();
    };

    return () => {
      closed = true;
      es.close();
      stopPolling();
    };
  }, []);

  return <LiveContext value={state}>{children}</LiveContext>;
}

export function useLive() {
  return useContext(LiveContext);
}

/** Latest raw value for a TeslaMate MQTT key, e.g. "battery_level". */
export function useLiveValue(key: string): string | undefined {
  return useLive().snap?.values[key]?.value;
}
