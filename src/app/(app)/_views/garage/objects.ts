import type { CarSnapshot } from "@/server/snapshot";

/**
 * The one place the Garage's object sentences live (work order 9, rule 1). The picture Garage and the 3D Garage both call
 * `garageText`, so the same object always says the same thing. The wording is moved here exactly as it was in scene.tsx.
 */
export type GarageId = "car" | "window" | "medals" | "calendar" | "gauges" | "documents" | "tools" | "photo" | "charger" | "tires" | "map";

export type GarageCtx = {
  s: CarSnapshot;
  car: { battery: number | null; range: number | null; live: boolean; savedAt: string | null; charging: boolean; plugged: boolean; kw: number | null };
  reachable: boolean;
  discreet: boolean;
  /** Formats a money amount, already hidden when amounts are hidden. */
  cash: (n: number) => string;
  temp: string;
  weather: string;
};

export type GarageText = { lines: string[]; href: string; label: string };

export function garageText(id: GarageId, { s, car, reachable, discreet, cash, temp, weather }: GarageCtx): GarageText {
  switch (id) {
    case "car": return { lines: [`${car.battery == null ? "No battery reading" : `${Math.round(car.battery)}% charged`}${car.range != null ? `, about ${Math.round(car.range)} km of range` : ""}${car.live ? "" : `. Saved value${car.savedAt ? ` from ${car.savedAt}` : ""}`}.`, `Odometer ${s.saved.odometer == null ? "not reported" : `${Math.round(s.saved.odometer).toLocaleString("en-CA")} km`}.`], href: "/?view=anatomy", label: "Take it apart: Anatomy" };
    case "window": return { lines: [`Outside temperature is ${temp}.`, weather === "rain" || weather === "snow" ? `The daily forecast calls for ${weather}.` : "The window changes with the light."], href: "/winter", label: "Weather and winter range" };
    case "medals": return { lines: [s.medals === 0 ? "No medal has been earned yet." : `${s.medals} ${s.medals === 1 ? "medal" : "medals"} earned.`], href: "/money/milestones", label: "The medal cabinet" };
    case "calendar": return { lines: ["The car's diary, one or two lines a day from the real numbers."], href: "/?view=board", label: "Open the Board" };
    case "gauges": return { lines: [s.week.goal ? `This week ${cash(s.week.earned)} of ${cash(s.week.goal)}.` : `This week ${cash(s.week.earned)}. No weekly goal is set.`], href: "/money", label: "Money" };
    case "documents": return { lines: [discreet ? "Document details are hidden." : s.docCount === 0 ? "No documents are in the Glovebox yet." : `${s.docCount} ${s.docCount === 1 ? "document" : "documents"} in the Glovebox.${s.doc && s.doc.left != null && s.doc.left <= 30 ? ` ${s.doc.title} runs out in ${s.doc.left} ${s.doc.left === 1 ? "day" : "days"}.` : ""}`], href: "/car/glovebox", label: "The Glovebox" };
    case "tools": return { lines: [s.wash?.last ? `The last wash was ${s.wash.daysSince} ${s.wash.daysSince === 1 ? "day" : "days"} ago.` : "No wash is logged yet."], href: "/car/care", label: "The care log" };
    case "photo": return { lines: ["Photos you added to drives, by day."], href: "/drives/albums", label: "Albums" };
    case "charger": return { lines: [!reachable ? "Charger state is unavailable." : car.charging ? `Charging${car.kw != null ? ` at ${Math.round(car.kw)} kW` : ""}.` : car.plugged ? "Plugged in, not charging." : "Not plugged in."], href: "/charging", label: "Charging" };
    case "tires": return { lines: [s.tireOn ? `On the car now: ${s.tireOn}.` : "No tire set is recorded yet."], href: "/car/tires", label: "Tires" };
    case "map": return { lines: ["Where you have been."], href: "/drives/places", label: "Places visited" };
  }
}
