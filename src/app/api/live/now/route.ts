import { snapshot } from "@/server/live";

export const dynamic = "force-dynamic";

// Polling fallback for when Server-Sent Events are blocked.
export function GET() {
  return Response.json(snapshot(), { headers: { "Cache-Control": "no-store" } });
}
