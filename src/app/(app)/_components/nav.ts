import { currentDestination } from "./destinations";
import {
  BarChart3,
  BatteryMedium,
  CarFront,
  Gauge,
  type LucideIcon,
  Moon,
  PlugZap,
  Zap,
  Snowflake,
  Wrench,
  CircleArrowUp,
  ShieldCheck,
  SprayCan,
  Briefcase,
  CircleDot,
} from "lucide-react";

/** Sub-pages of the Car hub, with the icons the hub cards use. */
export const carPages: { title: string; url: string; icon: LucideIcon; blurb: string }[] = [
  { title: "Charging", url: "/charging", icon: PlugZap, blurb: "Home bill and fast chargers" },
  { title: "Battery health", url: "/battery", icon: BatteryMedium, blurb: "Real range and warranty" },
  { title: "Energy", url: "/car/energy", icon: Zap, blurb: "Charging, driving and energy comparisons" },
  { title: "Winter", url: "/winter", icon: Snowflake, blurb: "Cold weather range" },
  { title: "Distance goal", url: "/pace", icon: Gauge, blurb: "When you reach your target km" },
  { title: "Service timeline", url: "/car/service", icon: Wrench, blurb: "What is due at which km" },
  { title: "Software updates", url: "/car/software", icon: CircleArrowUp, blurb: "Energy use before and after each update" },
  { title: "Sleep and wake", url: "/car/sleep", icon: Moon, blurb: "When the car sleeps, wakes and works" },
  { title: "Care", url: "/car/care", icon: SprayCan, blurb: "Washes, wipers, filters and the winter list" },
  { title: "Car documents", url: "/car/glovebox", icon: Briefcase, blurb: "Insurance, registration and loan papers" },
  { title: "Tires", url: "/car/tires", icon: CircleDot, blurb: "Sets, swaps and tread depth" },
  { title: "Unusual readings", url: "/car/guardian", icon: ShieldCheck, blurb: "Quiet notices when the car drifts from its normal" },
  { title: "TeslaMate dashboards", url: "/grafana", icon: BarChart3, blurb: "Drives, charges, efficiency and more" },
];

type Crumb = { title: string; url: string };

export function pageInfo(path: string, query: Pick<URLSearchParams, "get">, homeView: string): { title: string; parent?: Crumb } {
  const destination = currentDestination(path, query, homeView);
  if (destination) return {
    title: destination.title,
    parent: destination.parent && { title: destination.parent.title, url: destination.parent.href },
  };
  const [, area, id, sub] = path.split("/");
  if (area === "drives" && /^\d+$/.test(id ?? "")) {
    const parent = sub ? { title: "Drive detail", url: `/drives/${id}` } : { title: "All drives", url: "/drives" };
    return { title: sub === "seat" ? "Driver's Seat" : sub === "similar" ? "Similar drives" : "Drive detail", parent };
  }
  if (area === "drives" && id === "routes" && sub) return { title: "Route details", parent: { title: "Route library", url: "/drives/routes" } };
  if (area === "drives" && id === "road-trips" && sub) return { title: "Road trip debrief", parent: { title: "Road trips", url: "/drives/road-trips" } };
  if (area === "charging" && id) return { title: "Charging session", parent: { title: "Charging", url: "/charging" } };
  if (area === "year" && id) return { title: "Year in review", parent: { title: "Money insights", url: "/money/insights" } };
  return { title: "Model 3 Journal" };
}
