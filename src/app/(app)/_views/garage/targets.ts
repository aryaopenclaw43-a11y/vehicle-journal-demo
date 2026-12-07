const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0`;

// Hand-traced shapes over the garage picture (1344 x 752 pixels). Largest first, so smaller shapes sit on top.
export const SPOTS = [
  { id: "car", label: "The car", d: "M262 240 L1085 240 L1085 640 L262 640 Z" },
  { id: "window", label: "Window: the weather outside", d: "M340 98 L950 98 L950 162 L340 162 Z" },
  { id: "medals", label: "Trophy shelf: medals", d: "M10 150 L160 150 L160 275 L10 275 Z" },
  { id: "calendar", label: "Wall calendar: the car's diary", d: "M168 155 L256 160 L256 332 L170 332 Z" },
  { id: "gauges", label: "Brass gauges: money", d: `${circle(377, 210, 30)} ${circle(440, 210, 30)} ${circle(500, 210, 30)}` },
  { id: "documents", label: "Leather box: the Glovebox", d: "M308 278 L378 278 L378 316 L308 316 Z" },
  { id: "tools", label: "Tool chest: care log", d: "M392 262 L468 262 L468 314 L392 314 Z" },
  { id: "photo", label: "Framed photograph: albums", d: "M480 262 L526 262 L526 312 L480 312 Z" },
  { id: "charger", label: "Wall charger", d: "M1015 175 L1060 175 L1060 245 L1015 245 Z M1010 245 L1070 245 L1068 320 L1012 320 Z" },
  { id: "tires", label: "Tire rack", d: "M1100 85 L1325 85 L1325 245 L1100 245 Z" },
  { id: "map", label: "Map table: places and routes", d: "M1125 285 L1344 285 L1344 520 L1125 520 Z" },
] as const;
export type Id = (typeof SPOTS)[number]["id"];

// Picture shapes that belong to each growth stage's 3D nodes.
export const SPOT_NODES: Record<string, Id[]> = { decor_bench: [], obj_tools: ["tools"], obj_documents: ["documents"], obj_tires: ["tires"], obj_medals: ["medals"], obj_gauges: ["gauges"], obj_calendar: ["calendar"], obj_map: ["map"], obj_photo: ["photo"], obj_plaque: [] };

// The staged pictures share a different camera crop from G1/G2.
const GROWTH_SHAPES: Partial<Record<Id, string>> = {
  car: "M262 519 L292 443 L382 410 L484 346 L553 285 L657 243 L795 236 L897 247 L967 270 L1039 325 L1079 377 L1082 446 L1060 504 L1028 529 L947 536 L796 577 L737 588 L694 631 L587 643 L414 641 L312 607 L274 574 Z",
  calendar: "M165 157 L249 160 L253 333 L171 331 Z",
  gauges: `${circle(350, 200, 22)} ${circle(410, 200, 22)} ${circle(470, 200, 22)}`,
  medals: "M25 125 H148 V253 H25 Z",
  map: "M1080 477 L1285 466 L1320 554 L1315 700 L1106 714 Z",
  photo: "M478 245 H558 V315 H478 Z",
  tires: "M1094 188 L1308 184 L1304 511 L1095 492 Z",
};

export function garageTargets(staged: boolean, hidden: readonly string[], transitioning = false) {
  if (transitioning) return [];
  const excluded = new Set(staged ? hidden.flatMap((node) => SPOT_NODES[node] ?? []) : []);
  return SPOTS.filter(({ id }) => !excluded.has(id)).map(({ id, label, d }) => ({ id, label, d: staged ? GROWTH_SHAPES[id] ?? d : d }));
}
