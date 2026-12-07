import { getGlance } from "@/server/car-glance";

export const dynamic = "force-dynamic";

// Read-only, for an iPhone Shortcut or a widget app that can read JSON. Battery, range, state and the time of the last
// update only: no location and no money. Like the rest of the dashboard it is reachable only over local access.
export async function GET() {
  try {
    return Response.json(await getGlance(), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Could not read the car data" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
