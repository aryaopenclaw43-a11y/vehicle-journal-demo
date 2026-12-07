import type { Car } from "@/components/views/use-car";
import type { CarSnapshot } from "@/server/snapshot";

import type { Part } from "./parts";

const BAR_TO_PSI = 14.5038;
const NONE = "The car does not report this.";
const temperature = (n: number | null) => n == null ? "not reported" : `${Math.round(n)} °C`.replace("-", "−");

export type Fact = { lines: string[]; href?: string; hrefLabel?: string };

/** What is honestly known about a part. Real readings, a specification, or "The car does not report this". Never a made-up figure. */
export function facts(p: Part, c: Car, s: CarSnapshot): Fact {
  const pct = c.battery == null ? null : Math.round(c.battery);
  const corner = (k: string) => k.slice(-2);
  if (p.id.startsWith("wheel-") || p.id.startsWith("tire-")) {
    const bar = c.tires[corner(p.id) as "fl" | "fr" | "rl" | "rr"];
    return { lines: [bar == null ? `Tire pressure: ${NONE}` : `Tire pressure ${Math.round(bar * BAR_TO_PSI)} psi (${bar.toFixed(2)} bar)${c.live ? "" : ", saved value"}.`, "Recommended cold pressure is 42 psi. The drawing shows the wheel and its tire together."], href: "/car/tires", hrefLabel: "Tires" };
  }
  if (p.id.startsWith("brake-")) return { lines: [`Brake wear: ${NONE}`, "Record a brake service in the service timeline."], href: "/car/service", hrefLabel: "Service timeline" };
  if (p.id.startsWith("door-")) return { lines: [c.doorOpen == null ? `Door state: ${NONE}` : c.doorOpen ? "A door is open (the car does not say which)." : "All doors are closed."] };
  switch (p.id) {
    case "battery-pack": return { lines: [pct == null ? `Charge: ${NONE}` : `${pct}% charged${c.range != null ? `, about ${Math.round(c.range)} km of range` : ""}${c.live ? "" : `, saved value${c.savedAt ? ` from ${c.savedAt}` : ""}`}.`, "The pack is the flat battery under the floor."], href: "/battery", hrefLabel: "Battery health" };
    case "battery-lv": return { lines: [`The 12-volt battery: ${NONE}`] };
    case "drive-unit": return { lines: [`Motor temperature and wear: ${NONE}`, `Today the car has driven ${Math.round(s.today?.km ?? 0)} km.`], href: "/winter", hrefLabel: "Efficiency by temperature" };
    case "charge-port-door": return { lines: [c.charging ? `Charging${c.kw != null ? ` at ${Math.round(c.kw)} kW` : ""}.` : c.plugged ? "Plugged in, not charging." : "Not plugged in."], href: "/charging", hrefLabel: "Charging" };
    case "heat-pump": return { lines: [`Cabin ${temperature(c.inside)}, outside ${temperature(c.outside)}. ${c.climateOn ? "The climate is on." : "The climate is off, or the car does not report it."}`, `Coolant temperatures: ${NONE}`], href: "/winter", hrefLabel: "Winter" };
    case "coolant-lines": return { lines: [`Coolant temperatures: ${NONE}`] };
    case "seats-front": case "seats-rear": return { lines: [`Cabin ${temperature(c.inside)}. ${c.climateOn ? "The climate is on." : "The climate is off, or the car does not report it."}`, `Seat heater state: ${NONE}`] };
    case "screen": case "dashboard": return { lines: ["The central screen and the dashboard around it."], href: "/car/software", hrefLabel: "Software updates" };
    case "computer": return { lines: ["The car computer runs the software updates listed in the software history."], href: "/car/software", hrefLabel: "Software updates" };
    case "body-shell": return { lines: [`Odometer ${s.saved.odometer == null ? "not reported" : `${Math.round(s.saved.odometer).toLocaleString("en-CA")} km`}.`], href: "/car/service", hrefLabel: "Service timeline" };
    case "headlight-l": case "headlight-r": case "taillight-l": case "taillight-r": return { lines: [`Lamp condition: ${NONE}`] };
    case "suspension-front": case "suspension-rear": return { lines: [`Suspension wear: ${NONE}`], href: "/car/service", hrefLabel: "Service timeline" };
    default: return { lines: [NONE] };
  }
}

