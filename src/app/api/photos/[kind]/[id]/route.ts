import { revalidatePath } from "next/cache";

import { type Kind, readPhoto, savePhoto } from "@/server/uploads";

export const dynamic = "force-dynamic";

const kindOf = (k: string): Kind | null => (k === "drive" || k === "expense" ? k : null);

/** GET /api/photos/drive/<filename>: serves one stored photo. POST /api/photos/drive/<drive id>: uploads one. */
export async function GET(_req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const k = kindOf(kind);
  if (!k) return Response.json({ error: "Unknown kind" }, { status: 400 });
  const p = await readPhoto(k, id);
  if (!p) return Response.json({ error: "Not found" }, { status: 404 });
  return new Response(new Uint8Array(p.data), { headers: { "Content-Type": p.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function POST(req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const k = kindOf(kind);
  const refId = Number(id);
  if (!k || !Number.isInteger(refId) || refId <= 0) return Response.json({ ok: false, message: "Bad request." }, { status: 400 });
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ ok: false, message: "Choose a photo first." }, { status: 400 });
    const r = await savePhoto(k, refId, file);
    if (r.ok) revalidatePath("/", "layout");
    return Response.json(r, { status: r.ok ? 200 : 400 });
  } catch (e) {
    console.error("[photo upload]", e);
    return Response.json({ ok: false, message: "Couldn't save the photo." }, { status: 500 });
  }
}
