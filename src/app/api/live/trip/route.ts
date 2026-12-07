import { NextResponse } from "next/server";

import { getOpenTrip } from "@/server/home";

export const dynamic = "force-dynamic";

/** The drive TeslaMate has open right now, or null. The Live trip card adds the live speed, power and odometer. */
export async function GET() {
  try {
    return NextResponse.json({ trip: await getOpenTrip() }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[api trip]", e);
    return NextResponse.json({ trip: null, error: true }, { status: 500 });
  }
}
