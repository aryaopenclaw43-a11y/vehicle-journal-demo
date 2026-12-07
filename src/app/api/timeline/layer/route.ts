import { timelineLayer } from "@/server/timeline-places";
export async function GET(request: Request) {
  const layer = new URL(request.url).searchParams.get("view") ?? "";
  const data = await timelineLayer(layer);
  return data
    ? Response.json(data, { headers: { "Cache-Control": "private, no-store" } })
    : Response.json({ error: "Unknown map layer." }, { status: 400 });
}
