import { addDocument } from "@/server/ownership";

export const dynamic = "force-dynamic";

/** POST /api/documents: a glovebox document with an optional photo or PDF. Files go in the uploads volume. */
export async function POST(req: Request) {
  try {
    const f = await req.formData();
    const file = f.get("file");
    const r = await addDocument({
      kind: String(f.get("kind") ?? ""),
      title: String(f.get("title") ?? ""),
      expires_on: String(f.get("expires_on") ?? "") || null,
      note: String(f.get("note") ?? "") || null,
      file: file instanceof File ? file : null,
    });
    return Response.json(r, { status: r.ok ? 200 : 400 });
  } catch (e) {
    console.error("[api documents]", e);
    return Response.json({ ok: false, message: "Couldn't save it." }, { status: 500 });
  }
}
