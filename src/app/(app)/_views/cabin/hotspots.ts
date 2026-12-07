// Hand-traced shapes over the cabin picture (1344 x 752 pixels). Paths are in the picture's own coordinates, so they
// scale with it. Labels are real text, never part of the image.

export type SpotId = "windshield" | "screen" | "ambient" | "cluster" | "mirror" | "phone" | "glovebox" | "door" | "seats" | "visor";
export type Spot = { id: SpotId; label: string; d: string; stroke?: number };

export const AMBIENT_PATH = "M0 410 L190 352 L540 322 M840 322 L1140 345 L1344 405";
export const WINDSHIELD_PATH = "M135 70 L1225 62 L1070 295 L265 298 Z";

export const SPOTS: Spot[] = [
  { id: "windshield", label: "Windshield: the sky outside", d: WINDSHIELD_PATH },
  { id: "mirror", label: "Rear-view mirror: looking back", d: "M568 82 L786 84 L778 130 L574 132 Z" },
  { id: "screen", label: "Centre screen", d: "M540 290 L840 290 L840 475 L540 475 Z" },
  { id: "ambient", label: "Ambient light strip: what the car is doing", d: AMBIENT_PATH, stroke: 22 },
  { id: "cluster", label: "Behind the wheel: battery and speed", d: "M268 332 L440 332 L440 378 L268 378 Z" },
  { id: "phone", label: "Phone pad: Uber this week", d: "M598 512 L760 512 L760 592 L598 592 Z" },
  { id: "glovebox", label: "Glovebox: documents", d: "M840 500 L1130 500 L1130 640 L840 640 Z" },
  { id: "door", label: "Driver's door pocket: care", d: "M0 440 L130 440 L130 690 L0 690 Z" },
  { id: "seats", label: "Seats: cabin temperature", d: "M55 668 L520 668 L520 752 L55 752 Z M825 668 L1290 668 L1290 752 L825 752 Z" },
];
