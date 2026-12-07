import "server-only";

import { read } from "./db";
import { getAllDrives, localDay } from "./drive-data";
import { median } from "./route-library";
import { carId } from "./live";
import { sunTimes } from "@/lib/sun";

type Profile = { speed_s: number | null; speed_area: number | null; fast_s: number; accel_s: number | null; hard_s: number; used: number | null; recovered: number | null; temp_s: number | null; cold_s: number };

export const spokes = [
  { label: "High-speed share", unit: "%", scale: 100, note: "Share of sampled seconds at 90 km/h or more. A proxy for highway driving; TeslaMate does not record road class." },
  { label: "Mean speed", unit: "km/h", scale: 100, note: "Saved speed weighted by the following sample interval, including recorded stops." },
  { label: "Firm acceleration", unit: "%", scale: 100, note: "Share of usable intervals at least one second long where speed rose by at least 2 m/s². An estimate from saved speeds." },
  { label: "Energy recovered", unit: "%", scale: 100, note: "Estimated negative power integrated over recorded time, divided by estimated positive power. This is not a charger or battery meter." },
  { label: "Typical drive", unit: "km", scale: 50, note: "Median distance of indexed drives, using the saved drive distances." },
  { label: "Night starts", unit: "%", scale: 100, note: "Share of indexed drives that started before sunrise or after sunset in Demo region. This does not measure the share of minutes after dark." },
  { label: "Cold share", unit: "%", scale: 100, note: "Share of sampled seconds below 0 °C among intervals where outside temperature was recorded." },
];

export async function getDrivingDNA() {
  const [drives, profiles] = await Promise.all([getAllDrives(), read<{ drive_id: number; profile: Profile }>(
    "select t.drive_id, t.profile from journal.indexed_tracks t join drives d on d.id = t.drive_id where d.car_id = $1 and t.deleted_at is null and t.profile is not null", [carId],
  )]);
  const index = new Map(profiles.map((p) => [p.drive_id, p.profile]));
  const seasons = Map.groupBy(drives.filter((d) => index.has(d.id)), (d) => {
    const [y, m] = localDay(d.start).split("-").map(Number);
    return `${m === 12 ? y + 1 : y}-${m === 12 || m <= 2 ? 0 : m <= 5 ? 1 : m <= 8 ? 2 : 3}`;
  });
  const ratio = (a: number, b: number, min = 300, k = 100) => b >= min ? a / b * k : null;
  return [...seasons].sort(([a], [b]) => b.localeCompare(a)).slice(0, 4).map(([key, ds]) => {
    const [year, season] = key.split("-").map(Number);
    const name = season === 0 ? `Winter ${year - 1}–${year}` : `${["", "Spring", "Summer", "Autumn"][season]} ${year}`;
    const sum = (k: keyof Profile) => ds.reduce((s, d) => s + (index.get(d.id)?.[k] ?? 0), 0);
    const night = ds.map(({ start }) => {
      const sun = sunTimes(start);
      return !sun ? null : (start < sun.sunrise || start >= sun.sunset) ? 1 : 0;
    }).filter((n): n is 0 | 1 => n != null);
    return { name, count: ds.length, values: ds.length < 3 ? spokes.map(() => null) : [
      ratio(sum("fast_s"), sum("speed_s")), ratio(sum("speed_area"), sum("speed_s"), 300, 1),
      ratio(sum("hard_s"), sum("accel_s"), 30), ratio(sum("recovered"), sum("used"), 3600),
      median(ds.map((d) => d.km)), ratio(night.reduce<number>((s, n) => s + n, 0), night.length, 3),
      ratio(sum("cold_s"), sum("temp_s")),
    ] };
  });
}
