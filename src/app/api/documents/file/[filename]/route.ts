import { readDocument } from "@/server/ownership";

export const dynamic = "force-dynamic";

/** GET /api/documents/file/<name>: a stored document, only if the database knows the name. Never cached. */
export async function GET(_req: Request, { params }: { params: Promise<{ filename: string }> }) {
  const f = await readDocument((await params).filename);
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(f.data), { headers: { "Content-Type": f.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" } });
}
