import {
  BarChart3, BookOpen, CalendarDays, CarFront, LayoutGrid, ListPlus, Paintbrush, PiggyBank, Route, Settings,
} from "lucide-react";

import { GRAFANA_DASHBOARDS, GRAFANA_GROUPS } from "@/lib/grafana-dashboards";
import { WORLDS } from "@/lib/journal-themes";
import { SETTING_GROUPS } from "@/lib/settings-schema";
import { SETTINGS_GROUPS } from "@/lib/settings-pages";
import { VIEWS, type ViewName } from "../_views/registry";

function destination(title: string, href: string, description = "", keywords = "", view?: ViewName) {
  return { id: href, title, href, description, keywords, view };
}

export type Destination = ReturnType<typeof destination>;
type Section = { title: string; items: Destination[] };

export const todayDestination = destination("Today", "/?view=today", "Battery, range and car care", "home");
export const autonomyDestination = destination("Autonomy", "/money/insights?panel=fsd#fsd-ownership", "FSD ownership", "full self driving subscription cost months paid");
export const replayDestination = destination("Drive replay", "/drives?replay=1", "Play the latest recorded drive", "last drive playback");
export const themesDestination = destination("Themes", "/settings/worlds", "Choose a world", "appearance colours");
export const settingsDestination = destination("Settings", "/settings", "Journal preferences");
const views = VIEWS.map((view) => destination(view.label, `/?view=${view.name}`, view.line, view.name === "map" ? "time machine drive replay" : view.name, view.name));
const viewSection = (title: string, names: ViewName[]): Section => ({
  title,
  items: names.flatMap((name) => views.filter((view) => view.view === name)),
});

export const branches = [
  {
    title: "Drives", icon: Route, overview: destination("All drives", "/drives", "Drive history"),
    sections: [
      { title: "History and routes", items: [
        replayDestination,
        destination("Route library", "/drives/routes", "Recorded recurring routes", "rename route"),
        destination("Journeys", "/drives/routes/journeys", "Trips with short stops"),
        destination("Road trips", "/drives/road-trips"),
        destination("Places visited", "/drives/places"),
        destination("Heat map", "/drives/map"),
        destination("Weekly pattern", "/drives/patterns"),
        destination("Driving DNA", "/drives/dna", "Driving habits"),
        destination("Compare drives", "/drives/compare"),
        destination("Firsts", "/drives/firsts"),
        destination("Records", "/drives/records"),
        destination("Collector cards", "/drives/records/cards", "Drive records and medals"),
        destination("Street passport", "/drives/streets"),
        destination("Street art", "/drives/streets/art"),
        destination("Drive albums", "/drives/albums"),
      ] },
      { title: "Trips and earnings", items: [
        destination("Uber and family", "/trips", "Classify driving sessions"),
        destination("Shift screen", "/trips/shift"),
        destination("Earnings", "/trips/earnings"),
        destination("Best hours", "/trips/earnings/hours"),
        destination("True hourly wage", "/trips/earnings/wage"),
        destination("Weather pay", "/trips/earnings/weather"),
        destination("Earning areas", "/trips/earnings/areas"),
        destination("Shift game plan", "/trips/earnings/game-plan"),
        destination("Tax summary", "/trips/earnings/tax"),
      ] },
    ],
  },
  {
    title: "Car care", icon: CarFront, overview: destination("Car care", "/car"),
    sections: [{ title: "Vehicle", items: [
      autonomyDestination,
      destination("Charging", "/charging", "Charging sessions and costs"),
      destination("Charger map", "/charging/map"),
      destination("Battery health", "/battery", "Real range and warranty"),
      destination("Where every kWh went", "/car/energy", "Energy flow"),
      destination("Charging Lab", "/car/energy/charging-lab", "Compare charging sessions"),
      destination("Chart Lab", "/car/lab", "Explore recorded variables and experiments"),
      destination("Winter", "/winter"),
      destination("Distance goal", "/pace", "Odometer target"),
      destination("Service timeline", "/car/service"),
      destination("Care log", "/car/care", "Washes, filters and wipers"),
      destination("Tires", "/car/tires", "Tire sets, swaps and tread"),
      destination("Glovebox", "/car/glovebox", "Car documents"),
      destination("Sleep and wake", "/car/sleep"),
      destination("Software updates", "/car/software"),
      destination("Unusual readings", "/car/guardian", "Guardian notices"),
      destination("Myth lab", "/car/myths"),
      destination("Window sticker", "/car/sticker"),
    ] }],
  },
  {
    title: "Money", icon: PiggyBank, overview: destination("Money", "/money"),
    sections: [{ title: "Ownership costs", items: [
      destination("Ledger", "/money/entries", "Money entries and receipts"),
      destination("Close the week", "/money/week-review", "Review a recorded week and set its Ledger seal"),
      destination("Calculator", "/calculator"),
      destination("Payoff planner", "/money/planner"),
      destination("Money insights", "/money/insights"),
      destination("Monthly report", "/money/report"),
      destination("Gas twin", "/money/gas-twin"),
      destination("Month duel", "/money/duel", "Compare months"),
      destination("Money playground", "/money/playground", "Try a money change"),
      destination("Money instruments", "/money/instruments"),
      destination("Milestones", "/money/milestones", "Medals"),
    ] }],
  },
  {
    title: "Journal", icon: BookOpen, overview: destination("Digital mind", "/mind", "Notes and memories", "vault"),
    sections: [{ title: "Records and keepsakes", items: [
      destination("Files", "/mind/files"),
      destination("Eras", "/mind/eras"),
      destination("Daily covers", "/mind/covers"),
      destination("Time bookmarks", "/mind/bookmarks"),
      destination("Front Page archive", "/front-page/archive"),
      destination("Gallery", "/gallery"),
      destination("Monthly film posters", "/gallery/film-posters", "Recorded months as downloadable film posters"),
      destination("Print Shop", "/print", "Printable keepsakes and yearbook", "year book"),
      destination("Postcard of the day", "/print/postcard", "Make a postcard from a recorded day"),
      destination("Corkboard", "/mind/corkboard", "Places, Vault photos, postcards and bookmarks"),
      destination("Monthly recap", "/recap"),
    ] }],
  },
  {
    title: "Views", icon: LayoutGrid,
    sections: [
      viewSection("Car spaces", ["garage", "cabin", "anatomy", "wipe", "modelkit"]),
      viewSection("Maps and replay", ["map", "seat", "snowglobe", "orbit"]),
      viewSection("Instruments", ["board", "pitwall", "thermal", "bignumber", "terminal", "flipdots", "watch", "amplifier", "astroclock", "windtunnel", "flightdeck", "glassroof"]),
      { title: "Daily stories", items: [todayDestination, ...viewSection("Daily stories", ["frontpage", "story", "sentence"]).items] },
      viewSection("Driving art", ["treerings", "blanket", "daydial", "zen", "landscape", "snowflakes"]),
    ],
  },
  {
    title: "All dashboards", icon: BarChart3, overview: destination("All dashboards", "/grafana", "TeslaMate dashboards", "grafana charts"),
    sections: [
      { title: "Journal dashboards", items: [
        ...views.filter((view) => view.view === "board" || view.view === "map"),
        destination("Glance", "/glance"),
        destination("Figures", "/figures"),
        destination("Kiosk display", "/kiosk"),
        destination("Presentation display", "/presentation"),
      ] },
      ...GRAFANA_GROUPS.map((group) => ({
        title: group,
        items: GRAFANA_DASHBOARDS.filter((dash) => dash.group === group).map((dash) =>
          destination(dash.title, `/grafana/${dash.slug}`, dash.blurb, "Grafana TeslaMate")),
      })),
    ],
  },
  {
    title: "Themes", icon: Paintbrush, overview: themesDestination,
    themes: true,
    sections: [{ title: "Appearance", items: [
      destination("Light, dark and motion", "/settings/appearance", "Appearance and motion", "privacy demo hide amounts theme contrast units tire pressure"),
      destination("Home scenes", "/settings/appearance?panel=scenes#home-scenes", "Background pictures"),
      destination("Touches", "/settings/touches"),
      destination("Home view", "/settings/home", "Choose a start view"),
      destination("Simple mode", "/settings/simple-mode"),
      destination("House rules", "/settings/house-rules", "Set local alert conditions", "notifications charging battery windows"),
    ] }],
  },
  {
    title: "All features", icon: ListPlus, overview: destination("All features", "/features", "Every page and tool as cards", "everything list catalogue"),
    sections: [{ title: "Tools", items: [
      destination("Tire pressures", "/?view=today&tool=tires", "Open the pressure sheet"),
      destination("Tag a drive", "/trips?show=untagged", "Choose an untagged driving session"),
      destination("Rename route", "/drives/routes?tool=rename", "Choose a saved route"),
      destination("Export report", "/money/report?tool=export", "Choose a month and download a report"),
      destination("Walk into Garage", "/?view=garage&in=1", "3D scene", "step inside", "garage"),
      destination("Sit inside", "/?view=cabin&in=1", "3D Cabin", "interior", "cabin"),
      destination("Take it apart", "/?view=anatomy&in=1", "3D Anatomy", "exploded parts", "anatomy"),
      destination("Turntable", "/kiosk?face=garage3d", "3D kiosk display"),
      destination("Command centre", "/kiosk?face=command", "Three-panel TV dashboard"),
      destination("TV remote", "/kiosk/remote", "Pair a phone with the Command centre"),
      destination("Live map", "/map", "Current car location"),
      destination("Interface kit", "/kit", "Design and accessibility examples", "controls components"),
    ] }],
  },
  {
    title: "Settings", icon: Settings, overview: settingsDestination,
    sections: SETTINGS_GROUPS.map((group) => ({
      title: group.title,
      items: group.pages.map((page) => destination(page.title, `/settings/${page.slug}`, group.title,
        SETTING_GROUPS.find((schema) => schema.id === page.schema)?.fields.map((field) => field.label).join(" ") ?? "")),
    })),
  },
];

export const themeDestination = (title: string, id: string) => destination(title, `/settings/worlds?world=${id}`, "Preview this world", "theme colour appearance");

const catalog = [
  { ...todayDestination, area: "Home", parent: undefined },
  ...branches.flatMap((branch) => [
    ...(branch.overview ? [{ ...branch.overview, area: branch.title, parent: undefined }] : []),
    ...branch.sections.flatMap((section) => section.items.map((item) => ({
      ...item,
      area: branch.title === "All dashboards" && item.href.startsWith("/grafana/") ? `TeslaMate · ${section.title}` : branch.title,
      parent: branch.overview ?? todayDestination,
    }))),
  ]),
  ...WORLDS.map((world) => ({ ...themeDestination(world.label, world.id), area: "Themes", parent: themesDestination })),
];

export const destinations = catalog.filter((item, index) => catalog.findIndex((entry) => entry.id === item.id) === index);
export const destinationsById = new Map(destinations.map((item) => [item.id, item]));
export const defaultPins = ["/?view=garage", "/?view=anatomy", autonomyDestination.id, replayDestination.id];
export const TodayIcon = CalendarDays;

export function matchesDestination(item: Destination, query: string, area = "") {
  const haystack = `${item.title} ${item.description} ${item.keywords} ${area}`.toLowerCase();
  return query.toLowerCase().trim().split(/\s+/).every((word) => haystack.includes(word));
}

export function currentDestination(path: string, query: Pick<URLSearchParams, "get">, homeView: string) {
  let key = path;
  if (path === "/") {
    const timeline = ["day", "place", "drive", "charge", "t"].some((name) => query.get(name));
    const board = ["preview", "tomorrow", "diary"].some((name) => query.get(name));
    const view = query.get("view") ?? (timeline ? "map" : board ? "board" : homeView);
    key = `/?view=${view}`;
    const tool = query.get("tool");
    if (tool === "tires" && view === "today") key += "&tool=tires";
    else if (query.get("in") === "1" && ["garage", "cabin", "anatomy"].includes(view)) key += "&in=1";
  } else if (path === "/money/insights" && query.get("panel") === "fsd") key = autonomyDestination.id;
  else if (path === "/drives" && query.get("replay") === "1") key = replayDestination.id;
  else if (path === "/trips" && query.get("show") === "untagged") key += "?show=untagged";
  else if (path === "/drives/routes" && query.get("tool") === "rename") key += "?tool=rename";
  else if (path === "/money/report" && query.get("tool") === "export") key += "?tool=export";
  else if (path === "/kiosk" && query.get("face") === "garage3d") key += "?face=garage3d";
  else if (path === "/settings/appearance" && query.get("panel") === "scenes") key += "?panel=scenes#home-scenes";
  else if (path === "/settings/worlds" && query.get("world")) key += `?world=${query.get("world")}`;
  return destinationsById.get(key);
}
