import { attachments, isPreviewPhoto } from "@/server/vault/attachments";
import { readVault } from "@/server/vault/files";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const entry = (await attachments()).find((r) => r.id === id);
  const bytes = entry ? await readVault(entry.path) : null;
  if (!entry || !bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": entry.mime,
      "Content-Disposition": `${new URL(request.url).searchParams.get("inline") === "1" && isPreviewPhoto(entry) ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(entry.name).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
