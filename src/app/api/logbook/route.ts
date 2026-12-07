import { getLogbook, logbookCsv, logbookPdf } from "@/server/logbook";

export const dynamic = "force-dynamic";

const isDay = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export async function GET(req: Request) {
  const u = new URL(req.url);
  const from = u.searchParams.get("from");
  const to = u.searchParams.get("to");
  const format = u.searchParams.get("format") === "pdf" ? "pdf" : "csv";
  if (!isDay(from) || !isDay(to) || to < from) return new Response("Pick a valid date range.", { status: 400 });
  try {
    const l = await getLogbook(from, to);
    const name = `business-km-logbook-${from}-to-${to}`;
    if (format === "csv") {
      return new Response(logbookCsv(l), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${name}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }
    return new Response(Buffer.from(await logbookPdf(l)), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${name}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("[logbook]", e);
    return new Response("Couldn't make the logbook.", { status: 500 });
  }
}
