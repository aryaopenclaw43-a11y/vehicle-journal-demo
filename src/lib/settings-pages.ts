import {
  BatteryCharging,
  ShieldHalf,
  Plane,
  ClipboardCheck,
  BookOpen,
  Bell,
  Box,
  CloudUpload,
  HeartPulse,
  History,
  Fuel,
  HandCoins,
  Gauge,
  KeyRound,
  Laptop,
  Lightbulb,
  ShieldCheck,
  Sparkles,
  Landmark,
  type LucideIcon,
  MapPin,
  Palette,
  PiggyBank,
  Route,
  Send,
  Smartphone,
  Tag,
  Tags,
} from "lucide-react";

// The Settings root is a grouped list; each row opens one of these sub-pages (design report 7.10).
export type SettingsPage = {
  slug: string;
  title: string;
  icon: LucideIcon;
  /** Group id in settings-schema.ts whose fields become the rows. */
  schema?: string;
};
export type SettingsGroup = { title: string; pages: SettingsPage[] };

export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    title: "Money",
    pages: [
      { slug: "prices", title: "Prices", icon: Tag },
      { slug: "money", title: "Car, loan and goal", icon: Landmark, schema: "goal" },
      { slug: "planner", title: "Payoff planner", icon: PiggyBank, schema: "planner" },
      { slug: "fsd", title: "FSD and resale", icon: HandCoins, schema: "fsd" },
      { slug: "compare", title: "Gas car to compare with", icon: Fuel, schema: "compare" },
    ],
  },
  {
    title: "Car",
    pages: [
      { slug: "battery", title: "Battery and warranty", icon: BatteryCharging, schema: "battery" },
      { slug: "car", title: "Car and alerts", icon: Bell, schema: "car" },
      { slug: "house-rules", title: "House rules", icon: Bell },
      { slug: "places", title: "Places", icon: MapPin, schema: "places" },
      { slug: "trips", title: "Trips", icon: Route, schema: "trips" },
      { slug: "trip-meters", title: "Trip meters", icon: Gauge },
      { slug: "away", title: "Away mode", icon: Plane },
      { slug: "privacy-zones", title: "Privacy zones", icon: ShieldHalf },
      { slug: "tag-rules", title: "Tag rules", icon: Tags },
    ],
  },
  { title: "Display", pages: [{ slug: "appearance", title: "Appearance and motion", icon: Palette },{slug:"home",title:"Home view",icon:MapPin},{ slug: "touches", title: "Touches", icon: Sparkles },{ slug: "worlds", title: "Dashboard themes", icon: Palette },{ slug: "simple-mode", title: "Simple mode", icon: Lightbulb }] },
  {
    title: "System",
    pages: [
      { slug: "health", title: "Health", icon: HeartPulse },
      { slug: "trust", title: "Trust and audit", icon: ShieldCheck },
      { slug: "expected", title: "Expected entries", icon: ClipboardCheck, schema: "expected" },
      { slug: "engine-room", title: "Engine Room", icon: Gauge },
      { slug: "digital-mind", title: "Digital mind", icon: BookOpen },
      { slug: "activity", title: "Activity log", icon: History },
      { slug: "phone", title: "Phone access", icon: Smartphone },
      { slug: "backups", title: "Backups", icon: CloudUpload },
      { slug: "move", title: "Move to a new laptop", icon: Laptop },
      { slug: "telegram", title: "Telegram", icon: Send },
      { slug: "api", title: "Tesla's API", icon: KeyRound },
    ],
  },
  {
    title: "About",
    pages: [
      { slug: "whats-new", title: "What's new", icon: Sparkles },
      { slug: "3d-help", title: "How to use the 3D rooms", icon: Box },
      { slug: "wishes", title: "Wish list", icon: Lightbulb },
    ],
  },
];

export const SETTINGS_PAGES = SETTINGS_GROUPS.flatMap((g) => g.pages);
export const settingsPage = (slug: string) => SETTINGS_PAGES.find((p) => p.slug === slug);
