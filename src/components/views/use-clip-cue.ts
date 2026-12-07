"use client";

import { useState } from "react";

import type { ClipPlayback } from "./clip-layer";

export type ClipCue = { clip: string; playback?: ClipPlayback; event?: string };

/** Give transitions and live events priority over scenery. A one-shot stays consumed for its event. */
export function useClipCue(...cues: (ClipCue | false | null | undefined)[]) {
  const [played, setPlayed] = useState<ReadonlySet<string>>(() => new Set());
  const cue = cues.find((option): option is ClipCue => !!option && !played.has(option.event ?? option.clip));
  if (!cue) return { clip: undefined, playback: undefined, onEnded: undefined };
  const key = cue.event ?? cue.clip;
  return {
    clip: cue.clip,
    run: cue.event,
    playback: cue.playback,
    onEnded: () => setPlayed((prior) => new Set(prior).add(key)),
  };
}

/** A dusk event requires a change from daylight while the view is open. */
export function useDuskEvent(daylight: boolean) {
  const [phase, setPhase] = useState({ daylight, dusk: 0 });
  if (phase.daylight !== daylight) {
    setPhase({ daylight, dusk: phase.dusk + (daylight ? 0 : 1) });
  }
  return daylight ? 0 : phase.dusk;
}
