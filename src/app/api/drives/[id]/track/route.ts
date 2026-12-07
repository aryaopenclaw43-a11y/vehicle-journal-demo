import { getTrack } from "@/server/drives";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "Bad drive id" }, { status: 400 });
  try {
    return Response.json(await getTrack(id), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[track]", e);
    return Response.json({ error: "Couldn't load the route" }, { status: 500 });
  }
}
