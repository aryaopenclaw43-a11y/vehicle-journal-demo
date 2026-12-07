import { mapInfo } from "@/server/map-tiles";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(mapInfo(), { headers: { "Cache-Control": "private, max-age=60" } });
}
