import { cookies } from "next/headers";
import { validDay } from "@/lib/timeline";
import { read } from "@/server/db";

export async function GET(request: Request) {
  const day = new URL(request.url).searchParams.get("day") ?? "";
  if (!validDay(day)) return Response.json([], { status: 400 });
  if ((await cookies()).get("demo")?.value === "1") return Response.json([]);
  const marks = await read<{ id: number; seconds: number; note: string }>(
    "select id,seconds,note from journal.bookmarks where day = $1 and deleted_at is null order by seconds,id", [day],
  ).catch(() => null);
  return Response.json(marks ?? [], { status: marks ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
