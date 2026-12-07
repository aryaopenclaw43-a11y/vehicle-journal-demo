import { autonomyDestination, destinationsById, replayDestination } from "./destinations";

/**
 * The right-edge dock: car pictures, parts, photos, clips, Autonomy and themes gathered in one place.
 * Every entry is a destination that already exists in the catalogue (`destinations.ts`); a unit test checks they all resolve,
 * so renaming a page cannot leave a dead dock link.
 */
export type DockGroup = { id: "car" | "media" | "autonomy" | "themes"; label: string; hrefs: string[] };

export const DOCK_GROUPS: DockGroup[] = [
  {
    id: "car", label: "Car",
    hrefs: ["/?view=garage", "/?view=cabin", "/?view=anatomy", "/?view=wipe", "/?view=modelkit", "/?view=thermal", "/kiosk?face=garage3d", "/car/sticker", "/car/tires", "/car/service"],
  },
  {
    id: "media", label: "Photos and clips",
    hrefs: ["/gallery", "/drives/albums", "/gallery/film-posters", "/front-page/archive", "/mind/files", "/car/glovebox", "/mind/corkboard", replayDestination.id, "/settings/appearance?panel=scenes#home-scenes"],
  },
  { id: "autonomy", label: "Autonomy", hrefs: [autonomyDestination.id, "/?view=seat", replayDestination.id] },
  { id: "themes", label: "Themes", hrefs: ["/settings/worlds", "/settings/appearance", "/settings/appearance?panel=scenes#home-scenes", "/settings/touches", "/settings/home", "/settings/simple-mode"] },
];

/** Destinations that do not resolve, for the test. */
export const missingDockLinks = () => DOCK_GROUPS.flatMap((g) => g.hrefs.filter((h) => !destinationsById.has(h)));
