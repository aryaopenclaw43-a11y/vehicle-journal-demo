export const commandViews = {
  showroom: { title: "Showroom", path: null },
  map: { title: "Map", path: "/?view=map" },
  today: { title: "Today", path: null },
  cabin: { title: "Cabin", path: "/?view=cabin" },
  snowglobe: { title: "Snow Globe", path: "/?view=snowglobe" },
  money: { title: "Money instruments", path: "/money/instruments" },
  battery: { title: "Battery health", path: "/battery" },
  charging: { title: "Charging", path: "/charging" },
} as const;

export type CommandView = keyof typeof commandViews;
export const defaultZones: [CommandView, CommandView, CommandView] = ["showroom", "map", "today"];
export const isCommandView = (value: unknown): value is CommandView => typeof value === "string" && Object.hasOwn(commandViews, value);

export type CommandReplay = { day: string; seconds: number; playing: boolean; seekId: string };
export type PanelCommand = { revision: number; view: CommandView; replay?: CommandReplay };
export const REPLAY_READY = "journal-command-replay-ready";
export const REPLAY_STATE = "journal-command-replay-state";
