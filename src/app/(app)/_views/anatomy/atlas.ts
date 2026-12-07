import type { Kind } from "@/lib/guardian";

import type { PartId } from "./parts";

type AtlasSystem = {
  id: string;
  label: string;
  image: string;
  alt: string;
  parts: PartId[];
  href: string;
  link: string;
  notices: Kind[];
  pin: [number, number];
};

export const ATLAS: AtlasSystem[] = [
  { id: "skin", label: "Skin", image: "n3-1-body-ghost", alt: "Ghosted body shell and roof glass", parts: ["body-shell", "glass-roof", "trunk-lid"], href: "/car/care", link: "Car care", notices: [], pin: [64, 25] },
  { id: "skeleton", label: "Skeleton", image: "n3-2-chassis", alt: "Front and rear suspension and the pack frame", parts: ["suspension-front", "suspension-rear"], href: "/car/service", link: "Service timeline", notices: [], pin: [68, 66] },
  { id: "heart", label: "Heart and blood", image: "n3-3-battery-hv", alt: "Battery pack and orange high-voltage cables", parts: ["battery-pack", "charge-port-door"], href: "/battery", link: "Battery health", notices: ["drain", "charging"], pin: [76, 57] },
  { id: "muscles", label: "Muscles", image: "n3-4-drive-unit", alt: "Rear motor and half-shafts", parts: ["drive-unit"], href: "/pace", link: "Pace", notices: ["efficiency"], pin: [85, 47] },
  { id: "lungs", label: "Lungs", image: "n3-5-thermal", alt: "Heat pump, radiator and highlighted coolant lines", parts: ["heat-pump", "coolant-lines"], href: "/winter", link: "Winter", notices: ["weather"], pin: [22, 61] },
  { id: "nerves", label: "Nerves", image: "n3-6-wiring-sensors", alt: "Wiring looms, computers and illustrative camera positions", parts: ["wiring", "computer", "battery-lv"], href: "/car/software", link: "Software updates", notices: ["silence"], pin: [50, 37] },
  { id: "feet", label: "Feet", image: "n3-7-wheels-brakes", alt: "Four wheels with tires and their four brakes", parts: ["wheel-fl", "wheel-fr", "wheel-rl", "wheel-rr", "brake-fl", "brake-fr", "brake-rl", "brake-rr"], href: "/car/tires", link: "Tires", notices: ["tires"], pin: [51, 69] },
];

// The isolated brake discs sit differently in N3-7. Keep the original D1 masks for N2.
export const ATLAS_BRAKES: Partial<Record<PartId, string>> = {
  "brake-fr": "M208 575 a26 30 0 1 0 52 0 a26 30 0 1 0 -52 0 Z",
  "brake-fl": "M355 616 a27 31 0 1 0 54 0 a27 31 0 1 0 -54 0 Z",
  "brake-rl": "M881 587 a26 29 0 1 0 52 0 a26 29 0 1 0 -52 0 Z",
  "brake-rr": "M1088 567 a26 29 0 1 0 52 0 a26 29 0 1 0 -52 0 Z",
};
