export const DEFAULT_WORLD = "car-world";
export const JOURNAL_THEMES = [
  { id: "car-world", label: "Car World", line: "A quiet garage at blue hour.", swatch: ["#131a21", "#a0def2"], mode: "dark" },
  { id: "clay-studio", label: "Clay Studio", line: "Warm daylight in the design studio.", swatch: ["#352e28", "#e0b991"], mode: "light" },
  { id: "night-drive", label: "Night Drive", line: "A charging stop after dark.", swatch: ["#131a16", "#bad795"], mode: "dark" },
  { id: "alpine", label: "Alpine Lodge", line: "Snow, pine and a mountain lodge.", swatch: ["#17231c", "#c1dec0"], mode: "light" },
  { id: "lunar", label: "Lunar Observatory", line: "Silver instruments in a lunar hangar.", swatch: ["#11141c", "#e8bd78"], mode: "dark" },
  { id: "blueprint", label: "Engineering Blueprint", line: "The car as a technical drawing.", swatch: ["#071c32", "#a5d9fa"], mode: "dark" },
  { id: "desert", label: "Desert Modern", line: "Terracotta in the afternoon sun.", swatch: ["#30221c", "#ffbc92"], mode: "light" },
  { id: "botanical", label: "Botanical Conservatory", line: "A green glasshouse and botanical paper.", swatch: ["#202719", "#cdddab"], mode: "light" },
  { id: "midnight", label: "Midnight Tokyo", line: "Neon reflected on wet asphalt.", swatch: ["#0b1420", "#7ce1e5"], mode: "dark" },
  { id: "sunday", label: "Sunday Motoring Edition", line: "A printed motoring journal.", swatch: ["#282320", "#efbaae"], mode: "light" },
  { id: "rally", label: "Rally Paddock", line: "Race-day red and vintage timing sheets.", swatch: ["#2a2520", "#ffb395"], mode: "light" },
] as const;
export const journalTheme = (id: string | undefined) => JOURNAL_THEMES.find((theme) => theme.id === id);

export const APP_WORLDS = [
  { id: "retro-arcade", label: "Retro arcade", line: "Neon instruments over a perspective grid.", swatch: ["#211636", "#eb9cf8"] },
  { id: "swiss-poster", label: "Swiss poster", line: "A crisp grid, strong type and a single red accent.", swatch: ["#f7f5f2", "#a31d27"] },
  { id: "yacht", label: "Yacht", line: "Teak surfaces with brass instrument accents.", swatch: ["#2c211c", "#e9c17d"] },
  { id: "track-world", label: "Track", line: "Carbon weave and red stitching.", swatch: ["#1a1d23", "#ffa69f"] },
  { id: "ink", label: "Ink", line: "Rice paper, dark brush marks and vermilion.", swatch: ["#f7efdf", "#9b392d"] },
] as const;

export const WORLDS = [
  ...JOURNAL_THEMES,
  ...APP_WORLDS,
  { id: "none", label: "Normal", line: "The usual look.", swatch: ["#0c0d0f", "#d8c29d"] },
  { id: "prairie", label: "Prairie dusk", line: "Warm earth browns and a wheat-gold accent.", swatch: ["#120e08", "#e0a93f"] },
  { id: "harbour", label: "Harbour", line: "Deep sea blue-greys with a pale teal accent.", swatch: ["#070f14", "#7fc4d6"] },
  { id: "rednight", label: "Red night", line: "Shades of red on black, to protect night vision.", swatch: ["#0a0000", "#ff5a4a"] },
] as const;
export type WorldId = (typeof WORLDS)[number]["id"];
