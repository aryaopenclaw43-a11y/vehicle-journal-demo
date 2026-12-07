import "server-only";

import { PDFDocument, type PDFFont, rgb, StandardFonts } from "pdf-lib";

import { monthName } from "./charging";
import { getMonthReport } from "./money-extra";

// One printable page for a month. Standard PDF fonts only, so the text stays plain ASCII, like the landlord bill.
const INK = rgb(0.1, 0.12, 0.16);
const MUTE = rgb(0.42, 0.46, 0.52);
const LINE = rgb(0.85, 0.87, 0.9);

export async function reportPdf(month: string): Promise<{ bytes: Uint8Array; filename: string }> {
  const r = await getMonthReport(month);
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Model 3 report, ${monthName(month)}`);
  pdf.setCreator("Model 3 journal");
  const page = pdf.addPage([612, 792]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const L = 56;
  const R = 612 - 56;
  let y = 792 - 64;
  const text = (s: string, x: number, size = 11, font: PDFFont = regular, color = INK) => page.drawText(s, { x, y, size, font, color });
  const right = (s: string, size = 11, font: PDFFont = regular, color = INK) => page.drawText(s, { x: R - font.widthOfTextAtSize(s, size), y, size, font, color });
  const rule = () => page.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: 0.6, color: LINE });
  const $ = (n: number) => `$${n.toFixed(2)}`;
  const row = (label: string, value: string, strong = false, note?: string) => {
    text(label, L, 11, strong ? bold : regular);
    right(value, 11, strong ? bold : regular);
    y -= 14;
    if (note) {
      text(note, L, 9, regular, MUTE);
      y -= 12;
    }
    y -= 6;
    rule();
    y -= 16;
  };

  text("Monthly report", L, 22, bold);
  y -= 22;
  text(monthName(month), L, 13, regular, MUTE);
  y -= 30;
  rule();
  y -= 18;
  row("Km driven", `${Math.round(r.km).toLocaleString("en-CA")} km`);
  row("Uber earnings (with tips)", $(r.earned), false, "Entries covering several days are spread evenly over those days.");
  row("Charging at home (landlord bill)", $(r.chargingBill));
  row("Charging away from home", $(r.awayCost));
  row("Expenses", $(r.expenses));
  row("Loan paid this far", $(r.loanPaid), false, `Still owed at the end of the month: ${$(r.loanBalance)}`);
  row(`Saved against a ${r.carName}`, $(r.gasSaved), true, "Gas the same km would have cost, minus electricity.");
  y -= 8;
  text("Made by the Model 3 journal from TeslaMate's data and your own entries. Not tax advice.", L, 8.5, regular, MUTE);

  return { bytes: await pdf.save(), filename: `model3-report-${month}.pdf` };
}
