import { yearbookPdf } from "@/server/yearbook-pdf";

export const dynamic = "force-dynamic";

/** GET /api/yearbook?year=2026: a one-page PDF of the year. */
export async function GET(req: Request) {
  const y = Number(new URL(req.url).searchParams.get("year") ?? new Date().getFullYear());
  if (!Number.isInteger(y) || y < 2000 || y > 2100) return new Response("Year must look like 2026", { status: 400 });
  try {
    const { bytes, filename } = await yearbookPdf(y);
    return new Response(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[yearbook]", e);
    return new Response("Couldn't make the PDF.", { status: 500 });
  }
}
