"use client";

import { useEffect, useState } from "react";

import type { RecordedTrack } from "./replay";

export function useDriveTrack(id: number, fallback: RecordedTrack, enabled: boolean) {
  const [full, setFull] = useState<{ id: number; track: RecordedTrack } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const request = new AbortController();
    void fetch(`/api/drives/${id}/track`, { signal: request.signal })
      .then((response) => response.ok ? response.json() as Promise<RecordedTrack> : null)
      .then((track) => {
        if (!request.signal.aborted && track && track.t.length > 1) setFull({ id, track });
      })
      .catch(() => { /* The loaded route is still available. */ });
    return () => request.abort();
  }, [enabled, id]);
  return full?.id === id ? full.track : fallback;
}
