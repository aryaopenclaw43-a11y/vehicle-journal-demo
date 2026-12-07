import { getZones } from "@/server/privacy-zones";

const options = { headers: { "Cache-Control": "private, no-store" } };

/** The privacy zones, for posters built in the browser to cut a trail at the circle's edge. Served even in Demo, because they only ever hide things. */
export async function GET() {
  return getZones().then((zones) => Response.json(zones.map(({ lat, lon, radius, id }) => ({ id, name: "", lat, lon, radius })), options)).catch(() => Response.json([], options));
}
