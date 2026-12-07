import Link from "next/link";
import {
  BarChart3, BatteryCharging, BookOpen, Box, CarFront, Images, Layers3, Map as MapIcon, Newspaper, Paintbrush,
  PiggyBank, Play, Route, Settings, Snowflake, SplitSquareHorizontal, Warehouse, Wrench, Zap, type LucideIcon,
} from "lucide-react";

/**
 * The Home feature grid: one small picture card per main feature, so nothing is hidden behind a text list.
 * Pictures are existing approved local illustrations (see docs/VISUAL_ASSETS.md); no new artwork.
 * `view` matches a view name so cards for views switched off in Touches are left out.
 */
export const FEATURES: { title: string; href: string; Icon: LucideIcon; art?: string; view?: string }[] = [
  { title: "Drives", href: "/drives", Icon: Route, art: "/scenes/highway-sunrise-960.webp" },
  { title: "Drive replay", href: "/drives?replay=1", Icon: Play, art: "/views/showroom/rear-three-quarter-720.webp" },
  { title: "Time machine", href: "/?view=map", Icon: MapIcon, art: "/views/covers/cv2-long-drive-720.webp", view: "map" },
  { title: "Charging", href: "/charging", Icon: Zap, art: "/scenes/charging-home-960.webp" },
  { title: "Battery health", href: "/battery", Icon: BatteryCharging, art: "/views/wipe/xray-720.webp" },
  { title: "Car care", href: "/car", Icon: Wrench, art: "/views/showroom/wheel-720.webp" },
  { title: "Money", href: "/money", Icon: PiggyBank, art: "/views/money/scales/brass-balance-720.webp" },
  { title: "Uber and earnings", href: "/trips", Icon: CarFront, art: "/views/covers/cv15-late-night-720.webp" },
  { title: "Garage", href: "/?view=garage", Icon: Warehouse, art: "/views/cabin-garage-extra/ex7-garage-plugged-720.webp", view: "garage" },
  { title: "Cabin", href: "/?view=cabin", Icon: CarFront, art: "/views/cabin/more/passenger-dash-960.webp", view: "cabin" },
  { title: "Anatomy", href: "/?view=anatomy", Icon: Layers3, art: "/views/anatomy/n2-720.webp", view: "anatomy" },
  { title: "The Wipe", href: "/?view=wipe", Icon: SplitSquareHorizontal, art: "/views/wipe/thermal-720.webp", view: "wipe" },
  { title: "Model Kit", href: "/?view=modelkit", Icon: Box, art: "/views/modelkit/assembled-720.webp", view: "modelkit" },
  { title: "Front Page", href: "/?view=frontpage", Icon: Newspaper, art: "/views/covers/cv11-new-record-720.webp", view: "frontpage" },
  { title: "Journal", href: "/mind", Icon: BookOpen, art: "/views/covers/cv1-quiet-day-720.webp" },
  { title: "Gallery", href: "/gallery", Icon: Images, art: "/scenes/boreal-lake-960.webp" },
  { title: "Winter", href: "/winter", Icon: Snowflake, art: "/scenes/blizzard-960.webp" },
  { title: "Themes", href: "/settings/worlds", Icon: Paintbrush, art: "/views/home-themes/car-world.webp" },
  { title: "All dashboards", href: "/grafana", Icon: BarChart3 },
  { title: "Settings", href: "/settings", Icon: Settings },
];

export function FeatureCard({ title, href, Icon, art }: { title: string; href: string; Icon: LucideIcon; art?: string }) {
  return <Link href={href} className="today-explore rounded-[18px] border">
    {art ? <img src={art} width={360} height={140} alt="" loading="lazy" decoding="async" /> : <Icon className="today-explore-art" aria-hidden />}
    <span><Icon size={18} aria-hidden /> {title}</span>
  </Link>;
}
