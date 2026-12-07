import { cookies } from "next/headers";
import { readMeters } from "@/server/trip-meters";

const options = { headers: { "Cache-Control": "private, no-store" } };

/** The trip meters and their totals for the Home card. Demo gets nothing. */
export async function GET() {
  if ((await cookies()).get("demo")?.value === "1") return Response.json(null, options);
  return readMeters().then((meters) => Response.json(meters, options)).catch(() => Response.json(null, { ...options, status: 503 }));
}
