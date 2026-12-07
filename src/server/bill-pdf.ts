import "server-only";

import { PDFDocument, type PDFFont, rgb, StandardFonts } from "pdf-lib";

import { getChargingMonth, monthName } from "./charging";

// Plain, printable bill for the landlord. Standard PDF fonts only, so the text stays ASCII.
const INK = rgb(0.1, 0.12, 0.16);
const MUTE = rgb(0.42, 0.46, 0.52);
const LINE = rgb(0.85, 0.87, 0.9);

export async function billPdf(month: string): Promise<{ bytes: Uint8Array; filename: string; total: number; kwh: number }> {
  const d = await getChargingMonth(month);
  if (d.month !== month) throw new Error("No such month");

  const pdf = await PDFDocument.create();
  pdf.setTitle(`Car charging bill, ${monthName(month)}`);
  pdf.setCreator("Model 3 journal");
  const page = pdf.addPage([612, 792]); // US Letter
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const L = 56;
  const R = 612 - 56;
  let y = 792 - 64;

  const text = (s: string, x: number, size = 10.5, font: PDFFont = regular, color = INK) =>
    page.drawText(s, { x, y, size, font, color });
  const right = (s: string, xr: number, size = 10.5, font: PDFFont = regular, color = INK) =>
    page.drawText(s, { x: xr - font.widthOfTextAtSize(s, size), y, size, font, color });
  const rule = (thick = 0.6, color = LINE) => page.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: thick, color });
  const $ = (n: number) => `$${n.toFixed(2)}`;
  const tz = "UTC";

  text("Car charging bill", L, 22, bold);
  y -= 22;
  text(monthName(month) + (d.isCurrent ? " (month not finished yet)" : ""), L, 13, regular, MUTE);
  y -= 18;
  if (d.homePlace) {
    text(`Charging at ${d.homePlace}`, L, 10.5, regular, MUTE);
    y -= 14;
  }
  text(`Tesla Model 3. Prepared ${new Date().toLocaleDateString("en-CA", { timeZone: tz, day: "numeric", month: "long", year: "numeric" })}.`, L, 10.5, regular, MUTE);
  y -= 34;

  // Total box
  text("Amount owed", L, 11, regular, MUTE);
  right("Energy used", R, 11, regular, MUTE);
  y -= 26;
  text($(d.bill), L, 26, bold);
  right(`${d.homeKwh.toFixed(1)} kWh`, R, 18, regular);
  y -= 18;
  const rateText = d.rates.length ? d.rates.map((r) => `$${r.toFixed(4)}`).join(" and ") : "-";
  text(`${d.homeKwh.toFixed(1)} kWh x ${rateText} per kWh`, L, 10.5, regular, MUTE);
  y -= 30;

  // Table
  const cols = { date: L, start: L + 120, dur: L + 190, outlet: L + 270, kwh: R - 80, cost: R };
  text("Date", cols.date, 9.5, bold, MUTE);
  text("Start", cols.start, 9.5, bold, MUTE);
  text("Duration", cols.dur, 9.5, bold, MUTE);
  text("Outlet", cols.outlet, 9.5, bold, MUTE);
  right("kWh", cols.kwh, 9.5, bold, MUTE);
  right("Cost", cols.cost, 9.5, bold, MUTE);
  y -= 8;
  rule();
  y -= 16;

  const rows = d.home;
  for (const c of rows) {
    if (y < 120) break; // one page is plenty for a month of home charging
    const date = c.start.toLocaleDateString("en-CA", { timeZone: tz, weekday: "short", day: "numeric", month: "short" });
    const start = c.start.toLocaleTimeString("en-CA", { timeZone: tz, hour: "numeric", minute: "2-digit" });
    const dur = c.minutes < 60 ? `${c.minutes} min` : `${Math.floor(c.minutes / 60)} h ${c.minutes % 60} min`;
    text(date, cols.date);
    text(start.replace(/ /g, " "), cols.start);
    text(dur, cols.dur);
    text(c.kind === "other" ? "Other" : c.kind, cols.outlet);
    right(c.used.toFixed(2), cols.kwh);
    right($(c.cost), cols.cost);
    y -= 17;
  }
  for (const e of d.manual) {
    if (y < 120) break;
    const day = (s: string) => new Date(`${s}T12:00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", day: "numeric", month: "short" });
    text(e.end === e.start ? day(e.start) : `${day(e.start)} to ${day(e.end)}`, cols.date);
    text(`From the ${e.source} (not logged by TeslaMate)`, cols.start);
    right(e.kwh.toFixed(2), cols.kwh);
    right($(e.cost), cols.cost);
    y -= 17;
  }
  if (!rows.length && !d.manual.length) {
    text("No charging at home this month.", L, 10.5, regular, MUTE);
    y -= 17;
  }
  y += 5;
  rule(0.9, INK);
  y -= 17;
  text("Total", cols.date, 10.5, bold);
  right(d.homeKwh.toFixed(2), cols.kwh, 10.5, bold);
  right($(d.bill), cols.cost, 10.5, bold);
  y -= 22;
  for (const s of d.split) {
    text(`${s.kind === "other" ? "Other" : s.kind} outlet: ${s.n} charge${s.n === 1 ? "" : "s"}, ${s.kwh.toFixed(1)} kWh, ${$(s.cost)}`, L, 10, regular, MUTE);
    y -= 14;
  }

  // Notes
  y = Math.max(y - 20, 96);
  const notes = [
    "Energy is measured by the car while charging (TeslaMate, wall side of the car's charger).",
    "Charging at public fast chargers is not included.",
  ];
  if (d.manual.length)
    notes.push(`${d.manualKwh.toFixed(1)} kWh was taken from the Tesla app's charge stats for days the logger missed.`);
  if (d.missed.km > 1)
    notes.push(`The car's logger was offline for part of this month. About ${Math.round(d.missed.kwh)} kWh of charging may be missing.`);
  for (const n of notes) {
    text(n, L, 9, regular, MUTE);
    y -= 12;
  }

  const bytes = await pdf.save();
  return { bytes, filename: `charging-bill-${month}.pdf`, total: d.bill, kwh: d.homeKwh };
}
