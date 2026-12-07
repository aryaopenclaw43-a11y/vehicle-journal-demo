import "server-only";

import { PDFDocument, type PDFFont, rgb, StandardFonts } from "pdf-lib";
import { sheetPdf } from "@/lib/print-templates";

import { getBattery } from "./battery";
import { getServiceTimeline, getSoftwareHistory } from "./car-history";
import { getCharges, TZ } from "./journal-data";
import { listingSheet } from "./print-templates";

// A record for a buyer. No money, no places, no routes. Standard PDF fonts only, so text stays ASCII.
const INK = rgb(0.1, 0.12, 0.16);
const MUTE = rgb(0.42, 0.46, 0.52);
const LINE = rgb(0.85, 0.87, 0.9);
const ACC = rgb(0.55, 0.42, 0.18);
const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, "").replace(/\s+/g, " ").trim();

export async function binderPdf(): Promise<{ bytes: Uint8Array; filename: string }> {
  const [bat, service, software, charges] = await Promise.all([getBattery(), getServiceTimeline(), getSoftwareHistory().catch(() => []), getCharges()]);
  const pdf = await PDFDocument.create();
  pdf.setTitle("Tesla Model 3 record");
  pdf.setCreator("Model 3 journal");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const L = 56;
  const R = 612 - 56;
  let page = pdf.addPage([612, 792]);
  let y = 792 - 64;
  const need = (h: number) => {
    if (y - h < 60) {
      page = pdf.addPage([612, 792]);
      y = 792 - 64;
    }
  };
  const text = (s: string, x = L, size = 10.5, font: PDFFont = regular, color = INK) => page.drawText(ascii(s), { x, y, size, font, color });
  const h2 = (s: string) => {
    need(40);
    y -= 14;
    text(s, L, 14, bold);
    y -= 6;
    page.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: 0.6, color: LINE });
    y -= 16;
  };
  const line = (s: string, color = INK) => {
    need(16);
    text(s, L, 10.5, regular, color);
    y -= 15;
  };

  text("Tesla Model 3 record", L, 22, bold);
  y -= 20;
  text(`Prepared ${new Date().toLocaleDateString("en-CA", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" })} from the owner's own recordings. It has no money, places or routes.`, L, 10, regular, MUTE);
  y -= 26;
  line(`Odometer: ${Math.round(bat.odometer).toLocaleString("en-CA")} km`);
  if (bat.health != null) line(`Battery health: about ${bat.health.toFixed(1)}% of its first measured range (estimate from ${bat.points.length} full-charge readings).`);

  h2("Battery health over time");
  if (bat.points.length < 2) line("Not enough full-charge readings yet.", MUTE);
  else {
    need(150);
    const top = y;
    const w = R - L;
    const h = 120;
    const lo = Math.min(...bat.points.map((p) => p.health), 100) - 2;
    const hi = Math.max(...bat.points.map((p) => p.health), 100) + 1;
    const x = (i: number) => L + (i / (bat.points.length - 1)) * w;
    const yy = (v: number) => top - h + ((v - lo) / (hi - lo)) * h;
    page.drawRectangle({ x: L, y: top - h, width: w, height: h, borderColor: LINE, borderWidth: 0.6 });
    bat.points.forEach((p, i) => {
      if (i) page.drawLine({ start: { x: x(i - 1), y: yy(bat.points[i - 1].health) }, end: { x: x(i), y: yy(p.health) }, thickness: 1.6, color: ACC });
    });
    page.drawText(`${hi.toFixed(0)}%`, { x: L + 4, y: top - 12, size: 8, font: regular, color: MUTE });
    page.drawText(`${lo.toFixed(0)}%`, { x: L + 4, y: top - h + 4, size: 8, font: regular, color: MUTE });
    page.drawText(`${bat.points[0].day}  to  ${bat.points[bat.points.length - 1].day}`, { x: L + w - 130, y: top - h - 12, size: 8, font: regular, color: MUTE });
    y = top - h - 26;
  }

  h2("How it has been charged");
  const kwh = (f: (c: (typeof charges)[number]) => boolean) => charges.filter(f).reduce((s, c) => s + c.added, 0);
  const total = kwh(() => true);
  if (total <= 0) line("No charging recorded yet.", MUTE);
  else {
    const home = kwh((c) => c.atHome && c.kind !== "DC fast");
    const fast = kwh((c) => c.kind === "DC fast");
    const other = Math.max(0, total - home - fast);
    for (const [label, v] of [["Charged at home", home], ["Fast charging (DC)", fast], ["Other charging", other]] as const) line(`${label}: ${v.toFixed(0)} kWh (${((v / total) * 100).toFixed(0)}%)`);
    line(`${charges.length} charging sessions recorded, ${total.toFixed(0)} kWh added in total.`, MUTE);
  }

  h2("Service history");
  const done = service.items.filter((i) => i.kind === "done");
  if (!done.length) line("No service has been logged.", MUTE);
  for (const s of done) line(`${s.date ?? ""}   ${Math.round(s.km).toLocaleString("en-CA")} km   ${s.label}${s.note ? ` (${s.note})` : ""}`);

  h2("Software updates");
  if (!software.length) line("No updates recorded.", MUTE);
  for (const s of [...software].reverse()) line(`${s.installed.toLocaleDateString("en-CA", { timeZone: TZ })}   ${s.version}`);

  y -= 10;
  need(30);
  text("These figures are the owner's own recordings and estimates, not a warranty or an inspection.", L, 9, regular, MUTE);
  const listing = await PDFDocument.load(await sheetPdf(listingSheet({ odometer: bat.odometer, health: bat.health, serviceCount: done.length, chargeCount: charges.length })));
  for (const appendix of await pdf.copyPages(listing, [0])) pdf.addPage(appendix);
  return { bytes: await pdf.save(), filename: `model3-record-${new Date().toISOString().slice(0, 10)}.pdf` };
}
