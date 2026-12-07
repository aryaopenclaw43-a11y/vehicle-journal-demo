import { cookies } from "next/headers";
import { getMeter } from "@/server/money-instruments";

export async function GET() {
  const options = { headers: { "Cache-Control": "private, no-store" } };
  if ((await cookies()).get("demo")?.value === "1") return Response.json(null, options);
  return getMeter().then((meter) => Response.json(meter, options))
    .catch(() => Response.json(null, { ...options, status: 503 }));
}
