import { reportPdf } from "@/server/report-pdf";

export const dynamic = "force-dynamic";

/** GET /api/report/2026-11: the monthly report as a PDF. */
export async function GET(_req: Request, { params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return new Response("Use a month like 2026-11.", { status: 400 });
  try {
    const { bytes, filename } = await reportPdf(month);
    return new Response(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[report]", e);
    return new Response("Couldn't make the report.", { status: 500 });
  }
}
