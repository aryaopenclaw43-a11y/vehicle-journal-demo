import { validDay } from "@/lib/timeline";
import { getTimelineDays, today } from "@/server/timeline";
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const from = query.get("from") ?? today(),
    to = query.get("to") ?? today();
  if (
    !validDay(from) ||
    !validDay(to) ||
    from > to ||
    to > today() ||
    Date.parse(to) - Date.parse(from) > 61 * 86400000
  )
    return Response.json({ error: "Choose up to 62 days." }, { status: 400 });
  return Response.json(await getTimelineDays(from, to), { headers: { "Cache-Control": "private, no-store" } });
}
