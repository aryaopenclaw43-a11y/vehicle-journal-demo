import { readGlyphs } from "@/server/map-tiles";

export const dynamic = "force-dynamic";

/** Letters for street and place names, from the fonts folder stored on this PC. Unknown ranges answer empty. */
export async function GET(_req: Request, { params }: { params: Promise<{ stack: string; range: string }> }) {
  const p = await params;
  const face = decodeURIComponent(p.stack).split(",")[0].trim();
  const data = readGlyphs(face, p.range.replace(/\.pbf$/, ""));
  return new Response(data ? new Uint8Array(data) : new Uint8Array(0), {
    headers: { "Content-Type": "application/x-protobuf", "Cache-Control": "private, max-age=604800", "X-Content-Type-Options": "nosniff" },
  });
}
