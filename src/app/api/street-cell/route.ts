import { cookies } from "next/headers";
import { streetRuns } from "@/server/streets";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const opts = { headers: { "Cache-Control": "private, no-store" } };
  if ((await cookies()).get("demo")?.value === "1") return Response.json([], opts);
  if (!/^-?\d{1,7}:-?\d{1,7}$/.test(id)) return Response.json([], { ...opts, status: 400 });
  const [x, y] = id.split(":").map(Number);
  const rows = await streetRuns(x, y).catch(() => null);
  return Response.json(rows ?? [], { ...opts, status: rows ? 200 : 503 });
}
