import { billPdf } from "@/server/bill-pdf";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  if (!/^\d{4}-\d{2}$/.test(month)) return new Response("Month must look like 2026-11", { status: 400 });
  try {
    const { bytes, filename } = await billPdf(month);
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    const msg = (e as Error).message;
    return new Response(msg === "No such month" ? "No data for that month." : "Couldn't make the PDF.", {
      status: msg === "No such month" ? 404 : 500,
    });
  }
}
