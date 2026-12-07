import { addAttachment, FILE_LIMIT } from "@/server/vault/attachments";
import { rebuildVault } from "@/server/vault/export";
import { invalidateVaultSearch } from "@/server/vault/search";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const size = Number(request.headers.get("content-length"));
  if (size > FILE_LIMIT + 128 * 1024)
    return NextResponse.json({ error: "Choose a file up to 25 MB." }, { status: 413 });
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data;"))
    return NextResponse.json({ error: "Choose a file." }, { status: 415 });
  try {
    // Bound chunked requests as well as requests with a Content-Length header.
    const reader = request.body?.getReader();
    if (!reader) return NextResponse.json({ error: "Choose a file." }, { status: 400 });
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let length = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > FILE_LIMIT + 128 * 1024) {
        await reader.cancel();
        return NextResponse.json({ error: "Choose a file up to 25 MB." }, { status: 413 });
      }
      chunks.push(new Uint8Array(value));
    }
    const data = await new Response(new Blob(chunks), {
      headers: { "content-type": request.headers.get("content-type")! },
    }).formData();
    const file = data.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file." }, { status: 400 });
    const row = await addAttachment(file, String(data.get("target") ?? ""), String(data.get("caption") ?? ""));
    invalidateVaultSearch();
    await rebuildVault().catch(() => undefined);
    return NextResponse.json({ note: row.note });
  } catch (error) {
    const message =
      error instanceof Error && /^(Choose|Use|That|The vault)/.test(error.message)
        ? error.message
        : "The file could not be saved.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
