// Care log kinds, the winter and spring checklists, and the habit zones. No database. Work order 6, D1.

export const CARE_KINDS = [
  { value: "wash", label: "Wash", expense: "washes" },
  { value: "interior", label: "Interior clean", expense: "washes" },
  { value: "wipers", label: "Wipers", expense: "other" },
  { value: "washer_fluid", label: "Washer fluid", expense: "other" },
  { value: "cabin_filter", label: "Cabin filter", expense: "maintenance" },
  { value: "tire_rotation", label: "Tire rotation", expense: "tires" },
] as const;
export type CareKind = (typeof CARE_KINDS)[number]["value"];

export type ChecklistItem = { id: string; label: string; href?: string };
export const WINTER_LIST: ChecklistItem[] = [
  { id: "tires", label: "Winter tires on", href: "/car/tires" },
  { id: "wipers", label: "Wipers in good shape" },
  { id: "fluid", label: "Washer fluid topped up (winter grade)" },
  { id: "kit", label: "Emergency kit in the car" },
  { id: "cable", label: "Charge cable checked", href: "/charging" },
  { id: "pressure", label: "Tire pressures re-set for the cold", href: "/car" },
];
export const SPRING_LIST: ChecklistItem[] = [
  { id: "tires", label: "Summer tires on", href: "/car/tires" },
  { id: "wash", label: "Salt washed off, underbody too", href: "/car/care" },
  { id: "wipers", label: "Wipers replaced or checked" },
  { id: "pressure", label: "Tire pressures re-set for warmer days", href: "/car" },
  { id: "mats", label: "Winter mats out, interior cleaned", href: "/car/care" },
];

/** Which list is showing today: winter from October 1 to the end of November, spring from April 15 to the end of May. Else none. */
export function checklistFor(day: string): { season: string; kind: "winter" | "spring"; items: ChecklistItem[] } | null {
  const y = Number(day.slice(0, 4));
  const md = day.slice(5);
  if (md >= "10-01" && md <= "11-30") return { season: `winter-${y}`, kind: "winter", items: WINTER_LIST };
  if (md >= "04-15" && md <= "05-31") return { season: `spring-${y}`, kind: "spring", items: SPRING_LIST };
  return null;
}

/** "Kind to the battery" zones (general good practice, not a diagnosis). */
export const ZONES = {
  above90: { kind: 10, label: "Parked above 90%", good: "10% of the time or less" },
  below10: { kind: 2, label: "Below 10%", good: "2% of the time or less" },
  fast: { kind: 25, label: "Energy from fast chargers", good: "a quarter or less" },
} as const;

export function habitSentence(share: { above90: number | null; below10: number | null; fast: number | null }) {
  const known = [
    share.above90 != null ? share.above90 <= ZONES.above90.kind : null,
    share.below10 != null ? share.below10 <= ZONES.below10.kind : null,
    share.fast != null ? share.fast <= ZONES.fast.kind : null,
  ].filter((x): x is boolean => x != null);
  if (!known.length) return "Not enough history yet to say anything.";
  if (known.length < 3) return known.every(Boolean) ? "What can be judged so far sits in the kind zone. The rest needs more history." : "One measure is outside the kind zone. A small change is enough; none of this is urgent. The rest needs more history.";
  if (known.every(Boolean)) return "All of these sit in the kind zone. Nothing to change.";
  const out = known.filter((x) => !x).length;
  return out === 1 ? "One of these is outside the kind zone. A small change is enough; none of this is urgent." : "A couple of these are outside the kind zone. Small changes help; none of this is urgent.";
}
