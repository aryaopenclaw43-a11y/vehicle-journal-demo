type Still = { small: string; large: string; smallWidth: number; largeWidth: number };
export type SceneOption = { id: string; label: string; preview?: string; focus?: string };

export type PhotoScene = {
  id: string;
  label: string;
  still: Still;
  portrait?: Still;
  video?: string;
  fallbackVideo?: string;
  weatherVideo?: { sky: "rain" | "snow"; src: string };
  key: string;
  scrim: number;
  focus: string;
};

export const photoScenes: readonly PhotoScene[] = [
  {
    id: "studio",
    label: "Demo parking deck",
    still: {
      small: "/scenes/demo-960.webp",
      large: "/scenes/demo-1536.webp",
      smallWidth: 960,
      largeWidth: 1536,
    },
    key: "#8aa6cf",
    scrim: 0.72,
    focus: "66% 54%",
  },
];

/** Open-Meteo weather codes used by both Auto and the existing sky layer. */
export function skyFor(code: number | null | undefined): "clear" | "cloud" | "rain" | "snow" {
  if (code == null || code <= 1) return "clear";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return "rain";
  return "cloud";
}

export type SceneConditions = {
  state?: string;
  pluggedIn: boolean;
  atHome: boolean;
  outside: number | null;
  code: number | null;
  daylight: boolean;
  hour: number;
  month: number;
  day: number;
};

export function pickScene(input: SceneConditions, available: ReadonlySet<string>): { id: string; reason: string } {
  const sky = skyFor(input.code);
  const freezing = input.outside != null && input.outside < 0;
  const night = !input.daylight;
  const autumn = input.month === 9 || input.month === 10 || (input.month === 11 && input.day <= 7);
  const choices = [
    { when: input.state === "charging" && input.pluggedIn && input.atHome, id: "charging-home", reason: "The car is charging at home." },
    { when: input.state === "driving" && input.daylight, id: "golden-hour", reason: "The car is driving during daylight." },
    { when: input.state === "driving" && night, id: "night-city", reason: "The car is driving after dark." },
    { when: night && freezing && input.code != null && sky === "clear", id: "aurora", reason: "It is below freezing, with a clear forecast after dark." },
    { when: night && sky === "rain", id: "night-city", reason: "The forecast calls for rain after dark." },
    { when: input.daylight && sky === "rain", id: "prairie-rain", reason: "The forecast calls for rain by day." },
    { when: night && sky === "snow", id: "snowy-clearing", reason: "The forecast calls for snow after dark." },
    { when: freezing || sky === "snow", id: "winter", reason: sky === "snow" ? "The forecast calls for snow." : "It is below freezing outside." },
    { when: input.hour >= 17 && input.outside != null && input.outside > 10, id: "golden-hour", reason: "It is evening and warmer than 10 °C." },
    { when: input.daylight && autumn, id: "mycar-autumn", reason: "It is daylight in the autumn season." },
    { when: input.month >= 6 && input.month <= 8 && input.daylight, id: "golden-hour", reason: "It is summer: the golden prairie." },
    { when: (input.month === 12 || input.month <= 2) && night, id: "aurora", reason: "It is winter and dark: the northern lights." },
    { when: input.month === 12 || input.month <= 2, id: "winter", reason: "It is winter: snow and cold light." },
    { when: true, id: "studio", reason: "Studio is the default when no other scene fits." },
  ];
  return choices.find(({ when, id }) => when && available.has(id))
    ?? { id: "minimal", reason: "No matching scene is available." };
}
