import { Activity, Armchair, Thermometer, Box, BookOpen, Gauge, Quote, Battery, Terminal, TreePine, Grid3x3, Clock, Watch, CircleDot, Volume2, Flower2, Mountain, Snowflake as Flake, Orbit as OrbitIcon, Newspaper, Snowflake, Warehouse, LayoutGrid, SlidersHorizontal, Puzzle, Wind, Plane, Compass, Sunrise, type LucideIcon, Map as MapIcon } from "lucide-react";

/**
 * The views the owner can switch between on Home. Adding a view touches this file and its own folder, nothing else.
 * `map` and `board` are the existing views and are drawn by the existing Home page, unchanged.
 */
export type ViewName = "map" | "board" | "cabin" | "anatomy" | "garage" | "pitwall" | "thermal" | "snowglobe" | "frontpage" | "story" | "seat" | "bignumber" | "sentence" | "terminal" | "treerings" | "blanket" | "daydial" | "flipdots" | "watch" | "amplifier" | "zen" | "landscape" | "snowflakes" | "orbit" | "wipe" | "modelkit" | "astroclock" | "windtunnel" | "flightdeck" | "glassroof";
export type NewViewName = Exclude<ViewName, "map" | "board">;
export type ViewDef = { name: ViewName; label: string; line: string; icon: LucideIcon; thumb: string | null; needsMap: boolean; darkOnly: boolean };

export const VIEWS: ViewDef[] = [
  { name: "map", label: "Map", line: "Time Machine on the Light Trails map", icon: MapIcon, thumb: null, needsMap: true, darkOnly: false },
  { name: "board", label: "Board", line: "The dashboard cards", icon: LayoutGrid, thumb: null, needsMap: false, darkOnly: false },
  { name: "cabin", label: "Cabin", line: "Sit in the car: every detail where it belongs", icon: Armchair, thumb: "/views/cabin/k1-night-720.webp", needsMap: false, darkOnly: true },
  { name: "anatomy", label: "Anatomy · Car parts", line: "The car taken apart, every part tappable", icon: Box, thumb: "/views/anatomy/n1-720.webp", needsMap: false, darkOnly: true },
  { name: "garage", label: "Garage", line: "Your own room: everything has its place", icon: Warehouse, thumb: "/views/garage/g1-night-720.webp", needsMap: false, darkOnly: true },
  { name: "pitwall", label: "Pit Wall", line: "Every live signal as its own scrolling trace", icon: Activity, thumb: null, needsMap: false, darkOnly: true },
  { name: "thermal", label: "Thermal", line: "The car in heat colours, from its own sensors", icon: Thermometer, thumb: "/views/anatomy/n1-720.webp", needsMap: false, darkOnly: true },
  { name: "snowglobe", label: "Snow Globe", line: "The city under glass, with the real weather inside", icon: Snowflake, thumb: null, needsMap: true, darkOnly: false },
  { name: "frontpage", label: "Front Page", line: "The car's day as the cover of a quiet magazine", icon: Newspaper, thumb: null, needsMap: false, darkOnly: false },
  { name: "story", label: "Story", line: "The car's whole life as one long page, by season", icon: BookOpen, thumb: null, needsMap: false, darkOnly: false },
  { name: "seat", label: "Driver's Seat", line: "Ride any drive you took, from behind the wheel", icon: Gauge, thumb: null, needsMap: false, darkOnly: false },
  { name: "bignumber", label: "The Big Number", line: "The battery percent, enormous", icon: Battery, thumb: null, needsMap: false, darkOnly: false },
  { name: "sentence", label: "The Sentence", line: "Home as one live paragraph", icon: Quote, thumb: null, needsMap: false, darkOnly: false },
  { name: "terminal", label: "The Terminal", line: "Every figure on one amber screen", icon: Terminal, thumb: null, needsMap: false, darkOnly: true },
  { name: "treerings", label: "Tree rings", line: "Your driving as growth rings", icon: TreePine, thumb: null, needsMap: false, darkOnly: false },
  { name: "blanket", label: "Temperature blanket", line: "Every day as a coloured square", icon: Grid3x3, thumb: null, needsMap: false, darkOnly: false },
  { name: "daydial", label: "Day dial", line: "The day as a 24-hour clock face", icon: Clock, thumb: null, needsMap: false, darkOnly: false },
  { name: "flipdots", label: "Flip-dot wall", line: "Battery and range on flipping discs", icon: CircleDot, thumb: null, needsMap: false, darkOnly: true },
  { name: "watch", label: "Watch face", line: "Home as a watch, battery as the ring", icon: Watch, thumb: null, needsMap: false, darkOnly: true },
  { name: "amplifier", label: "The amplifier", line: "Battery and power on twin needle meters", icon: Volume2, thumb: null, needsMap: false, darkOnly: true },
  { name: "zen", label: "Zen garden", line: "This month's drives as stones in raked sand", icon: Flower2, thumb: null, needsMap: false, darkOnly: false },
  { name: "landscape", label: "Year landscape", line: "Each month a hill, as tall as its kilometres", icon: Mountain, thumb: null, needsMap: false, darkOnly: false },
  { name: "snowflakes", label: "Snowflakes", line: "One flake for every drive below freezing", icon: Flake, thumb: null, needsMap: false, darkOnly: false },
  { name: "wipe", label: "The Wipe", line: "One slider between the car, its X-Ray, Thermal and exploded looks", icon: SlidersHorizontal, thumb: "/views/wipe/assembled-720.webp", needsMap: false, darkOnly: true },
  { name: "modelkit", label: "Model Kit", line: "The car as a plastic kit, built as the loan is paid off", icon: Puzzle, thumb: "/views/modelkit/sprue-720.webp", needsMap: false, darkOnly: true },
  { name: "astroclock", label: "Astronomical clock", line: "Sun, moon and the car's own cycles on one grand clock", icon: Compass, thumb: null, needsMap: false, darkOnly: true },
  { name: "windtunnel", label: "Wind tunnel", line: "Smoke over the car: smooth when efficiency is good, curling when it is not", icon: Wind, thumb: null, needsMap: false, darkOnly: true },
  { name: "flightdeck", label: "Flight deck", line: "Speed tape, fuel and engine gauges on an aircraft-style display", icon: Plane, thumb: null, needsMap: false, darkOnly: true },
  { name: "glassroof", label: "Glass roof", line: "Look up through the car's glass roof at the real sky", icon: Sunrise, thumb: null, needsMap: false, darkOnly: true },
  { name: "orbit", label: "Orbit", line: "Home as a sun, every place circling it", icon: OrbitIcon, thumb: null, needsMap: false, darkOnly: true },
];

export const isView = (v: unknown): v is ViewName => VIEWS.some((x) => x.name === v);
/** Views drawn by the new view host (the existing two are drawn by the Home page itself). */
export const isNewView = (v: unknown): v is NewViewName => isView(v) && v !== "map" && v !== "board";
