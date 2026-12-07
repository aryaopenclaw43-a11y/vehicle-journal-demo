import { type Kind, listPhotos } from "@/server/uploads";

export const dynamic = "force-dynamic";

/** GET /api/photos/expense/<id>/list: the photos on one expense or drive. */
export async function GET(_req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const refId = Number(id);
  if ((kind !== "drive" && kind !== "expense") || !Number.isInteger(refId)) return Response.json({ photos: [] }, { status: 400 });
  return Response.json({ photos: await listPhotos(kind as Kind, refId) }, { headers: { "Cache-Control": "no-store" } });
}
