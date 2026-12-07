// TeslaMate's own Grafana dashboards, shown inside this dashboard. UIDs come from the dashboards TeslaMate ships.
export type GrafanaDash = { slug: string; uid: string; title: string; blurb: string; group: string };

export const GRAFANA_GROUPS = ["Overview", "Driving", "Charging", "Battery and sleep", "Places and history", "System"] as const;

export const GRAFANA_DASHBOARDS: GrafanaDash[] = [
  { slug: "overview", uid: "kOuP_Fggz", title: "Overview", blurb: "The car at a glance", group: "Overview" },
  { slug: "drives", uid: "Y8upc6ZRk", title: "Drives", blurb: "Every drive, with speed and power", group: "Driving" },
  { slug: "drive-stats", uid: "_7WkNSyWk", title: "Drive stats", blurb: "Totals and records for your drives", group: "Driving" },
  { slug: "trip", uid: "FkUpJpQZk", title: "Trip", blurb: "One trip between two dates", group: "Driving" },
  { slug: "efficiency", uid: "fu4SiQgWz", title: "Efficiency", blurb: "Energy use by speed and temperature", group: "Driving" },
  { slug: "mileage", uid: "NjtMTFggz", title: "Mileage", blurb: "Odometer over time", group: "Driving" },
  { slug: "projected-range", uid: "riqUfXgRz", title: "Projected range", blurb: "Range at 100%, over time", group: "Driving" },
  { slug: "charges", uid: "TSmNYvRRk", title: "Charges", blurb: "Every charge, with cost and power", group: "Charging" },
  { slug: "charging-stats", uid: "-pkIkhmRz", title: "Charging stats", blurb: "Totals, cost and where you charge", group: "Charging" },
  { slug: "charge-level", uid: "WopVO_mgz", title: "Charge level", blurb: "Battery level over time", group: "Charging" },
  { slug: "battery-health", uid: "jchmRiqUfXgTM", title: "Battery health", blurb: "Capacity and degradation", group: "Battery and sleep" },
  { slug: "vampire-drain", uid: "zhHx2Fggk", title: "Vampire drain", blurb: "Battery lost while parked", group: "Battery and sleep" },
  { slug: "states", uid: "xo4BNRkZz", title: "States", blurb: "Driving, charging, asleep, online", group: "Battery and sleep" },
  { slug: "temperatures", uid: "teslamate-temperatures", title: "Temperatures", blurb: "Outside and cabin temperature", group: "Battery and sleep" },
  { slug: "locations", uid: "ZzhF-aRWz", title: "Locations", blurb: "Where the car has been", group: "Places and history" },
  { slug: "visited", uid: "RG_DxSmgk", title: "Visited", blurb: "A map of every place visited", group: "Places and history" },
  { slug: "timeline", uid: "SUBgwtigz", title: "Timeline", blurb: "Everything the car did, in order", group: "Places and history" },
  { slug: "statistics", uid: "1EZnXszMk", title: "Statistics", blurb: "Month and year totals", group: "System" },
  { slug: "updates", uid: "IiC07mgWz", title: "Software updates", blurb: "Firmware versions and dates", group: "System" },
  { slug: "database-info", uid: "jchmDbInfo", title: "Database information", blurb: "What TeslaMate has stored", group: "System" },
];

export const grafanaDash = (slug: string) => GRAFANA_DASHBOARDS.find((d) => d.slug === slug);
