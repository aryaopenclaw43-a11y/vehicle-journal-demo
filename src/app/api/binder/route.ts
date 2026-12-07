import { binderPdf } from "@/server/binder-pdf";

export const dynamic = "force-dynamic";

/** The resale binder: battery health, charging mix, service and software history. No money, places or routes. */
export async function GET() {
  try {
    const { bytes, filename } = await binderPdf();
    return new Response(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[binder]", e);
    return new Response("Couldn't make the PDF.", { status: 500 });
  }
}
