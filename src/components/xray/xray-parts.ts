/**
 * Hot-spot config for the X-Ray car. x and y are in the SVG's own 1000 x 420 box, so the dot sits on the drawing at any width.
 * `side` is where the label pill sits next to the dot. The car faces left, so the rear (charge port, motor) is on the right.
 */
export type PartKey = "pack" | "port" | "tires" | "cabin" | "motor" | "software";

export const VIEW = { w: 1000, h: 420 } as const;

export const PARTS: { key: PartKey; x: number; y: number; side: "l" | "r" | "t" | "b"; href?: string; phoneLabel?: boolean }[] = [
  { key: "cabin", x: 440, y: 150, side: "t", href: "/winter" },
  { key: "pack", x: 500, y: 282, side: "b", href: "/battery", phoneLabel: true },
  { key: "tires", x: 270, y: 300, side: "l" },
  { key: "motor", x: 730, y: 300, side: "b", href: "/pace" },
  { key: "port", x: 862, y: 254, side: "t", href: "/charging", phoneLabel: true },
  { key: "software", x: 640, y: 118, side: "t", href: "/car/software" },
];

/** The floor line the wheels stand on. */
export const GROUND = 358;

/** The pack: 20 cells across the floor of the car. */
export const PACK = { x: 310, y: 268, w: 380, h: 28, cells: 20 } as const;
