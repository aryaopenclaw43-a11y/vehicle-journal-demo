import { cookies } from "next/headers";

import { validDay } from "@/lib/timeline";
import { getAllDrives, localDay, localParts } from "@/server/drive-data";
import { getCharges, today } from "@/server/journal-data";
import { getTimelineTrack } from "@/server/timeline";
import { getEarningRows, share } from "@/server/uber";
import { trimTrack } from "@/lib/privacy-zones";
import { getZones } from "@/server/privacy-zones";

export async function GET(request: Request) {
  const jar = await cookies();
  if (jar.get("demo")?.value === "1") return new Response(null, { status: 403 });
  const query = new URL(request.url).searchParams;
  const day = query.get("day") ?? "";
  if (!validDay(day) || day > today()) return new Response(null, { status: 400 });

  const [allDrives, charges, earnings] = await Promise.all([getAllDrives(), getCharges(), getEarningRows()]);
  const drives = allDrives.filter((drive) => localDay(drive.start) === day);
  const charging = charges.filter((charge) => charge.day === day);
  if (!drives.length && !charging.length) return new Response(null, { status: 404 });
  // Privacy zones: a cover that may be shared starts and ends each drive's trail at the edge of any zone.
  const zones = await getZones().catch(() => []);
  const raw = drives.length ? await getTimelineTrack(day) : null;
  const track = raw ? trimTrack(raw, zones) : null;
  const temps = drives.flatMap(({ temp }) => temp == null ? [] : [temp]);
  const temp = temps.length ? temps.reduce((sum, value) => sum + value, 0) / temps.length : 0;
  const hue = Math.round(Math.max(18, Math.min(230, 140 - temp * 5)));
  const hour = localParts(drives.at(-1)?.start ?? charging[0].start).hour;
  const dark = hour < 7 || hour >= 19;
  const kwh = drives.reduce((sum, drive) => sum + (drive.whKm ?? 0) * drive.km / 1000, 0);
  const earned = earnings.some((entry) => share(entry, day, day, "amount") + share(entry, day, day, "tips") > 0);
  const paths: string[] = [];
  if (track && track.t.length > 1) {
    const flat = Math.cos(track.lat[0] * Math.PI / 180);
    const xs = track.lon.map((value) => value * flat);
    const ys = track.lat.map((value) => -value);
    const x0 = Math.min(...xs);
    const y0 = Math.min(...ys);
    const w = Math.max(...xs) - x0;
    const h = Math.max(...ys) - y0;
    const scale = Math.min(660 / Math.max(w, 1e-7), 900 / Math.max(h, 1e-7));
    let last = -1;
    for (let i = 0; i < track.t.length; i++) {
      const split = last >= 0 && track.t[i] - track.t[i - 1] >= 300;
      if (last >= 0 && !split && i - last < 1 + Math.floor(track.t.length / 900) && i < track.t.length - 1) continue;
      const point = `${(450 + (xs[i] - x0 - w / 2) * scale).toFixed(1)} ${(770 + (ys[i] - y0 - h / 2) * scale).toFixed(1)}`;
      paths.push(`${last < 0 || split ? "M" : "L"}${point}`);
      last = i;
    }
  }

  const path = paths.join(" ");
  const layers = Math.min(12, Math.max(1, Math.floor(Math.sqrt(Math.max(0, kwh)) * 2)));
  const strokes = Array.from({ length: layers }, (_, i) =>
    `<path d="${path}" stroke="hsl(${hue} 85% ${dark ? 75 : 28}%)" stroke-width="${5 + i * 3}" opacity="${i ? 0.13 / layers : 0.58}" transform="rotate(${i * 2} 450 770)"/>`,
  ).join("");
  const ink = dark ? "#f6effa" : "#211c2a";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1600" viewBox="0 0 900 1600">
  <defs><radialGradient id="sky" cx="36%" cy="32%" r="78%"><stop stop-color="hsl(${hue} 47% ${dark ? 31 : 87}%)"/><stop offset="1" stop-color="hsl(${hue} 35% ${dark ? 9 : 70}%)"/></radialGradient></defs>
  <rect width="900" height="1600" fill="url(#sky)"/><rect x="52" y="52" width="796" height="1496" rx="24" stroke="${ink}" stroke-opacity=".35" fill="none"/>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
  ${path ? strokes : '<circle cx="450" cy="770" r="127" stroke="#888" opacity=".35" />'}
  ${earned && path ? `<path d="${path}" stroke="#d9a742" stroke-width="2.5"/>` : ""}
  </g><text x="105" y="1420" fill="${ink}" font-family="serif" font-size="47">Journal</text>
  <text x="106" y="1470" fill="${ink}" font-family="monospace" font-size="25">${day}</text></svg>`;
  return new Response(svg, { headers: {
    "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "private, no-store",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    ...(query.get("download") === "1" && { "Content-Disposition": `attachment; filename="journal-cover-${day}.svg"` }),
  } });
}
