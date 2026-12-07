import { CUTOUTS } from "./cutouts";
import { PARTS, type PartId } from "./parts";

export const PICTURE_WIDTH = 1344;
export const PICTURE_HEIGHT = 752;
type Bounds = readonly [x: number, y: number, width: number, height: number];

// Boxes follow the existing hand-traced shapes in parts.ts. The same viewBox places
// the illustrations and the hit targets, so resizing cannot move them apart.
const BOUNDS: Record<PartId, Bounds> = {
  "glass-roof": [898, 20, 331, 62],
  "body-shell": [466, 137, 510, 212],
  "hood": [360, 216, 172, 48],
  "trunk-lid": [909, 130, 140, 74],
  "door-fl": [104, 223, 132, 148],
  "door-rl": [241, 232, 92, 122],
  "door-fr": [1003, 219, 122, 147],
  "door-rr": [1134, 229, 87, 120],
  "charge-port-door": [1230, 265, 45, 25],
  "dashboard": [375, 380, 210, 90],
  "screen": [455, 383, 60, 33],
  "seats-front": [613, 341, 171, 130],
  "seats-rear": [796, 344, 161, 108],
  "battery-pack": [531, 583, 351, 108],
  "battery-lv": [711, 530, 54, 38],
  "drive-unit": [1035, 520, 105, 65],
  "heat-pump": [165, 485, 130, 93],
  "coolant-lines": [287, 468, 112, 92],
  "wiring": [381, 476, 565, 107],
  "computer": [622, 528, 66, 20],
  "suspension-front": [269, 532, 176, 115],
  "suspension-rear": [849, 530, 175, 102],
  "wheel-fl": [420, 618, 100, 112],
  "wheel-fr": [70, 575, 105, 115],
  "wheel-rl": [1020, 600, 95, 110],
  "wheel-rr": [1180, 550, 90, 102],
  "brake-fl": [425, 598, 35, 22],
  "brake-fr": [285, 595, 35, 27],
  "brake-rl": [1000, 580, 35, 32],
  "brake-rr": [1172, 590, 30, 32],
  "headlight-l": [160, 397, 68, 35],
  "headlight-r": [220, 400, 98, 41],
  "taillight-l": [1048, 391, 73, 39],
  "taillight-r": [1130, 391, 70, 38],
};

function layer(id: string, [x, y, width, height]: Bounds, opacity = 1) {
  return <image key={id} href={`/views/anatomy/parts/${id}.webp`} {...{ x, y, width, height, opacity }} />;
}

export function ExplodedPicture({ dim }: { dim: boolean }) {
  return (
    <svg
      viewBox={`0 0 ${PICTURE_WIDTH} ${PICTURE_HEIGHT}`}
      role="img"
      aria-label="Exploded Model 3 illustration with the body and underbody behind the individual parts"
      className="pointer-events-none absolute inset-0 size-full"
      style={{ opacity: dim ? 0.2 : 1 }}
    >
      {layer("ghost-body", [431, 148, 585, 244], 0.32)}
      {layer("underbody", [272, 525, 785, 172], 0.55)}
      {PARTS.filter(({ id }) => CUTOUTS.has(id)).map(({ id }) => layer(id, BOUNDS[id]))}
    </svg>
  );
}
