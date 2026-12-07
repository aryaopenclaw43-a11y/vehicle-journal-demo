import { readTile } from "@/server/map-tiles";

export const dynamic = "force-dynamic";

/** GET /api/tiles/roads/14/3767/5580: one square of the map stored on this PC. Nothing is fetched from outside. */
export async function GET(_req: Request, { params }: { params: Promise<{ set: string; z: string; x: string; y: string }> }) {
  const p = await params;
  const [z, x, y] = [p.z, p.x, p.y].map((v) => Number.parseInt(v, 10));
  if ((p.set !== "roads" && p.set !== "sat") || ![z, x, y].every(Number.isInteger)) return new Response(null, { status: 400 });
  const tile = readTile(p.set, z, x, y);
  // No street data for a square means empty ground. A missing photo answers 404 so the map keeps the wider photo.
  if (!tile) return new Response(null, { status: p.set === "sat" ? 404 : 204, headers: { "Cache-Control": "private, max-age=3600" } });
  return new Response(new Uint8Array(tile.data), {
    headers: {
      "Content-Type": p.set === "sat" ? "image/webp" : "application/x-protobuf",
      ...(tile.gzip ? { "Content-Encoding": "gzip" } : {}),
      "Cache-Control": "private, max-age=604800",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
