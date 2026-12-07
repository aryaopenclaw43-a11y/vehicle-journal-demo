import { getRoute } from "@/server/drives";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "Bad drive id" }, { status: 400 });
  try {
    return Response.json({ points: await getRoute(id) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[route]", e);
    return Response.json({ error: "Couldn't load the route" }, { status: 500 });
  }
}
