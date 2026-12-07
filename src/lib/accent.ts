// Accent colours (item 95). Each has a dark-theme and a light-theme value; every one is at least 4.5:1 against the
// page and card backgrounds in its theme. "car" picks from the car's paint colour as TeslaMate reports it.
export type AccentKey = "champagne" | "mist" | "sage" | "car";
export const ACCENTS: { value: AccentKey; label: string }[] = [
  { value: "champagne", label: "Champagne" },
  { value: "mist", label: "Mist blue" },
  { value: "sage", label: "Sage" },
  { value: "car", label: "Match the car" },
];
export const ACCENT_PAIRS: Record<Exclude<AccentKey, "car">, { dark: string; light: string }> = {
  champagne: { dark: "#d8c29d", light: "#7a5c2e" },
  mist: { dark: "#8fb4d9", light: "#2c5a8a" },
  sage: { dark: "#9bc4a3", light: "#2d6a3e" },
};
const CAR: Record<string, { dark: string; light: string }> = {
  PearlWhite: { dark: "#d6d2c8", light: "#5c5850" },
  SolidBlack: { dark: "#b5b8be", light: "#454850" },
  StealthGrey: { dark: "#b4bbc6", light: "#464e5a" },
  MidnightSilver: { dark: "#aab4c2", light: "#46505e" },
  DeepBlue: { dark: "#86a8e6", light: "#2a4f94" },
  UltraRed: { dark: "#e88a8a", light: "#a12b2b" },
  RedMulticoat: { dark: "#e88a8a", light: "#a12b2b" },
  QuicksilverMetallic: { dark: "#c2c8d0", light: "#4a525c" },
};
export function carAccent(color: string | null | undefined) {
  return (color && CAR[color]) || ACCENT_PAIRS.champagne;
}
export const isAccent = (v: string | undefined): v is AccentKey => v === "champagne" || v === "mist" || v === "sage" || v === "car";
