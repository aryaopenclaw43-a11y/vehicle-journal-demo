export const GROWTH_CLIPS = [
  "CG0-workbench-appears",
  "CG1-trophy-shelf-appears",
  "CG2-gauges-calendar-appear",
  "CG3-floor-polishes",
  "CG4-map-table-appears",
  "CG5-ceiling-lights-warm",
  "CG6-plaque-appears",
] as const;

const DOOR_CLIPS = {
  night: { closed: "CD2-night-door-closes", open: "CD1-night-door-rises" },
  day: { closed: "CD4-day-door-closes", open: "CD3-day-door-rises" },
} as const;

export type DoorPosition = "closed" | "half" | "open";

export function streetTransition(day: boolean, from: DoorPosition, to: DoorPosition) {
  if (from === to || from === "half" || to === "half") return undefined;
  return readyClip("clips-garage-door", DOOR_CLIPS[day ? "day" : "night"][to]);
}

export function readyClip(group: string, name: string) {
  return `/views/clips/${group}/${name}-1280.mp4`;
}

export function clipSource(clip: string | undefined, width: "phone" | "standard" | "wide") {
  if (width === "phone") return clip?.replace(/-1280\.mp4$/, "-720.mp4");
  if (width === "wide" && clip?.startsWith("/views/clips/")) return clip.replace(/-1280\.mp4$/, "-1920.mp4");
  return clip;
}
