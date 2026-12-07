import { cookies } from "next/headers";

import { getHighwaySigns } from "@/server/money-instruments";

export async function GET() {
  const options = { headers: { "Cache-Control": "private, no-store" } };
  if ((await cookies()).get("demo")?.value === "1") return Response.json(null, options);
  return getHighwaySigns()
    .then((signs) => Response.json(signs, options))
    .catch(() => Response.json(null, { ...options, status: 503 }));
}
