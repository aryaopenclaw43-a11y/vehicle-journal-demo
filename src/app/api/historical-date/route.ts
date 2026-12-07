import { cookies } from "next/headers";

import { parseHistoricalDate } from "@/lib/historical-date";
import { findHistoricalDate } from "@/server/historical-date";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

export async function GET(request: Request) {
  if ((await cookies()).get("demo")?.value === "1") {
    return Response.json({ message: "Recorded date lookups are hidden in Demo." }, { status: 403, headers });
  }
  const words = new URL(request.url).searchParams.get("words") ?? "";
  const phrase = words.length <= 100 ? parseHistoricalDate(words) : null;
  if (!phrase) return Response.json({ message: "That historical date phrase wasn’t recognised." }, { status: 400, headers });
  try {
    return Response.json(await findHistoricalDate(phrase), { headers });
  } catch {
    return Response.json({ message: "Recorded dates are unavailable right now. Try again later." }, { status: 503, headers });
  }
}
