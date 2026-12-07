import type { StripPicture } from "@/components/views/picture-strip";

type Picture = readonly [folder: string, file: string, label: string];

const TIRE = ["cutaways", "ca1-tire-cutaway", "Tire cross-section"] as const;
const DOOR = ["cutaways", "ca5-door-cutaway", "Front door cross-section"] as const;
const HANDLE = ["components", "cp15-flush-handle", "Flush exterior door handle"] as const;
const VALVE = ["components", "cp14-tire-valve-sensor", "Tire pressure sensor and valve"] as const;
const SUSPENSION = [
  ["components", "cp4-control-arm", "Control arm"],
  ["components", "cp5-ball-joint", "Ball joint"],
  ["components", "cp8-strut", "Strut"],
] as const;

const CUTAWAYS: Record<string, readonly Picture[]> = {
  tire: [TIRE],
  "battery-pack": [["cutaways", "ca2-battery-cell-cutaway", "Example battery cell cross-section"]],
  "drive-unit": [["anatomy", "part-cutaway-drive", "Drive unit cutaway"]],
  "glass-roof": [["cutaways", "ca4-roof-glass-cutaway", "Glass roof edge cross-section"]],
  "door-fl": [DOOR],
  "door-fr": [DOOR],
  "seats-front": [["cutaways", "ca6-seat-cutaway", "Front seat cross-section"]],
};

const COMPONENTS: Record<string, readonly Picture[]> = {
  "steering-rack": [["components", "cp3-tie-rod-end", "Outer tie rod end"]],
  "suspension-front": SUSPENSION,
  "suspension-rear": [["components", "cp4-control-arm", "Control arm"]],
  wheel: [["components", "cp6-hub-bearing", "Wheel hub bearing"], VALVE],
  tire: [VALVE],
  dashboard: [["components", "cp9-cabin-filter", "Cabin air filter"]],
  "coolant-lines": [["components", "cp12-coolant-reservoir", "Coolant reservoir"]],
  wiper: [["components", "cp13-washer-tank", "Washer fluid reservoir"]],
  door: [HANDLE],
  "charge-inlet": [["components", "cp20-onboard-charger", "Example onboard charger module"]],
};

export function extraPictures(part: string, kind: "cutaway" | "component"): StripPicture[] {
  const group = part.replace(/-(fl|fr|rl|rr|l|r)$/, "");
  const sources = kind === "cutaway" ? CUTAWAYS : COMPONENTS;
  return (sources[part] ?? sources[group] ?? []).map(([folder, file, label]) => ({
    src: `/views/${folder}/${file}`,
    alt: label,
    caption: `${label}. A generated illustration.`,
    widths: [1344, 720],
    contain: true,
  }));
}
