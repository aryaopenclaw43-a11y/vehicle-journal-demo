import { NextResponse } from "next/server";

import { getShiftTrail } from "@/server/shift";

export const dynamic = "force-dynamic";

/** The open shift's saved positions as [longitude, latitude]. Local data only. */
export async function GET() {
  try {
    return NextResponse.json({ points: await getShiftTrail() }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[api shift trail]", e);
    return NextResponse.json({ points: [], error: true }, { status: 500 });
  }
}
