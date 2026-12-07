import { validDay } from "@/lib/timeline";
import { getTimelineTrack, today } from "@/server/timeline";
export async function GET(_request: Request, { params }: { params: Promise<{ day: string }> }) {
  const { day } = await params;
  if (!validDay(day) || day > today()) return Response.json({ error: "Choose a valid day." }, { status: 400 });
  return Response.json(await getTimelineTrack(day), { headers: { "Cache-Control": "private, no-store" } });
}
