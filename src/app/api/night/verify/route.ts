import { verifyPrepared } from "@/server/prepared";

export const dynamic = "force-dynamic";

/** Each prepared figure against its live version, for the robot checker. Read only. */
export async function GET() {
  try {
    return Response.json({ figures: await verifyPrepared() }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[night verify]", e);
    return Response.json({ figures: [], error: true }, { status: 500 });
  }
}
