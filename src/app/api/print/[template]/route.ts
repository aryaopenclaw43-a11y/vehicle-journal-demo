import { cookies } from "next/headers";

import { chargingReceipt, forSaleListing, serviceVisit, wallCalendar, windowSticker } from "@/server/print-templates";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ template: string }> }) {
  const [{ template }, jar] = await Promise.all([params, cookies()]);
  const query = new URL(request.url).searchParams;
  if (jar.get("demo")?.value === "1") return new Response("Print templates are unavailable in Demo.", { status: 403 });
  try {
    let filename: string;
    let bytes: Uint8Array | null;
    if (template === "calendar") {
      const calendar = await wallCalendar();
      filename = `model3-calendar-${calendar.year}.pdf`;
      bytes = calendar.bytes;
    } else if (template === "charge") {
      const id = Number(query.get("id"));
      if (!Number.isSafeInteger(id) || id < 1) return new Response("Choose a charge session.", { status: 400 });
      filename = `model3-charge-${id}.pdf`;
      bytes = await chargingReceipt(id);
    } else if (template === "service" || template === "listing") {
      filename = `model3-${template}.pdf`;
      bytes = await (template === "service" ? serviceVisit() : forSaleListing());
    } else if (template === "sticker") {
      filename = "model3-window-sticker.pdf";
      bytes = await windowSticker();
    } else {
      return new Response("Print template not found.", { status: 404 });
    }
    if (!bytes) return new Response("Charge session not found.", { status: 404 });
    const disposition = query.get("download") === "1" ? "attachment" : "inline";
    return new Response(Buffer.from(bytes), { headers: {
      "Content-Type": "application/pdf", "Content-Disposition": `${disposition}; filename="${filename}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return new Response("The print template could not be prepared.", { status: 500 });
  }
}
