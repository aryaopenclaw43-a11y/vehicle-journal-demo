import { firstPositionDay } from "@/server/eras";

export async function GET() {
  const start = await firstPositionDay().catch(() => null);
  return Response.json({ start }, { headers: { "Cache-Control": "private, no-store" } });
}
