/**
 * Gear geometry for the dial casebacks in "Show the bones" (Work Order 8, A1 item 7).
 * Every gear uses the same module (tooth size), so gears of different sizes mesh. Angles are degrees, clockwise from 3 o'clock like SVG.
 */
export const MODULE = 3;
export const pitchRadius = (teeth: number) => (teeth * MODULE) / 2;

/** Corner points of a gear centred on the origin with a tooth centred at angle 0 (before any rotation). */
export function gearPoints(teeth: number): [number, number][] {
  const r = pitchRadius(teeth);
  const tip = r + MODULE * 0.9;
  const root = r - MODULE * 1.1;
  const pitch = (2 * Math.PI) / teeth;
  const pts: [number, number][] = [];
  const at = (angle: number, radius: number): [number, number] => [radius * Math.cos(angle), radius * Math.sin(angle)];
  for (let i = 0; i < teeth; i++) {
    const a = i * pitch;
    // A tooth is narrower than its gap at the pitch circle, so a neighbouring gear's teeth fit between.
    pts.push(at(a - 0.5 * pitch, root), at(a - 0.36 * pitch, root), at(a - 0.1 * pitch, tip), at(a + 0.1 * pitch, tip), at(a + 0.36 * pitch, root), at(a + 0.5 * pitch, root));
  }
  return pts;
}

export const gearPath = (teeth: number) => `M${gearPoints(teeth).map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")}Z`;

/** Rotation (degrees) for the small gear so its teeth sit in the gaps of the big gear (which has a tooth at 0), when the small gear lies in direction `phi` from the big one. */
export function meshRotation(bigTeeth: number, smallTeeth: number, phi: number): number {
  return phi * (1 + bigTeeth / smallTeeth) + 180 - 180 / smallTeeth;
}

export type PlacedGear = { cx: number; cy: number; teeth: number; rotation: number; ratio: number; role: "input" | "output" };

const OUT_TEETH = 20;
const IN_TEETH = 13;
const CENTRE = { x: 100, y: 112 };
/** Directions (degrees) of the input gears around the output gear, spread over the upper half of the dial back. */
const SPREAD: Record<number, number[]> = { 1: [-90], 2: [-135, -45], 3: [-155, -90, -25] };

/** The output gear in the middle and up to three input gears meshing with it. `ratio` is each gear's turn relative to the output (inputs turn the other way). */
export function casebackGears(inputs: number): PlacedGear[] {
  const n = Math.max(1, Math.min(3, inputs));
  const gap = pitchRadius(OUT_TEETH) + pitchRadius(IN_TEETH);
  const gears: PlacedGear[] = [{ ...{ cx: CENTRE.x, cy: CENTRE.y }, teeth: OUT_TEETH, rotation: 0, ratio: 1, role: "output" }];
  for (const phi of SPREAD[n]) {
    const rad = (phi * Math.PI) / 180;
    gears.push({
      cx: CENTRE.x + gap * Math.cos(rad),
      cy: CENTRE.y + gap * Math.sin(rad),
      teeth: IN_TEETH,
      rotation: meshRotation(OUT_TEETH, IN_TEETH, phi),
      ratio: -OUT_TEETH / IN_TEETH,
      role: "input",
    });
  }
  return gears;
}
