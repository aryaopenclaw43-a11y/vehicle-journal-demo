import { getHeat } from "@/server/drive-data";

export const dynamic = "force-dynamic";

/** Visited cells for the heat map, thinned on the server (about 100 m cells) so the answer stays small. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const y = u.searchParams.get("year");
  const year = y && /^\d{4}$/.test(y) ? Number(y) : null;
  const t = u.searchParams.get("tag");
  const tag = t && ["uber", "family", "personal", "none"].includes(t) ? t : null;
  try {
    return Response.json({ cells: await getHeat(year, tag) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[heat]", e);
    return Response.json({ cells: [], error: true }, { status: 500 });
  }
}
