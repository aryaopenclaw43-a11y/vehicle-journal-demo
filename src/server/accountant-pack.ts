import "server-only";

import { PDFDocument, type PDFFont, rgb, StandardFonts } from "pdf-lib";

import { csvCell } from "@/lib/csv-cell";
import { type ZipFile, zip } from "@/lib/zip";

import { getAllDrives, localDay } from "./drive-data";
import { read } from "./db";
import { TZ } from "./journal-data";
import { getLogbook, logbookCsv, logbookPdf } from "./logbook";
import { getHomeMoney } from "./money";
import { getEarningRows, getTaxSummary, share } from "./uber";
import { readPhoto } from "./uploads";

const csv = (rows: (string | number)[][]) => Buffer.from(`﻿${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`, "utf8");
const ascii = (s: string) => s.normalize("NFKD").replace(/[^\x20-\x7E]/g, "");
const money = (n: number) => n.toFixed(2);
const CAT: Record<string, string> = { tires: "Tires", washes: "Washes", parking: "Parking", repairs: "Repairs", insurance: "Insurance", other: "Other", winter_tires: "Winter tires", accessories: "Accessories", tint: "Window tint", maintenance: "Maintenance" };

async function simplePdf(title: string, lines: { text: string; bold?: boolean; gap?: number }[]) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([612, 792]);
  let y = 792 - 64;
  const draw = (t: string, size: number, font: PDFFont, color = rgb(0.1, 0.12, 0.16)) => {
    // wrap at about 92 characters
    const words = ascii(t).split(" ");
    let line = "";
    const out: string[] = [];
    for (const w of words) {
      if ((line + w).length > 92) { out.push(line.trim()); line = ""; }
      line += `${w} `;
    }
    out.push(line.trim());
    for (const l of out) {
      page.drawText(l, { x: 56, y, size, font, color });
      y -= size + 5;
    }
  };
  for (const l of lines) {
    if (l.gap) y -= l.gap;
    draw(l.text, l.bold ? 15 : 10.5, l.bold ? bold : regular);
  }
  return Buffer.from(await pdf.save());
}

/** One ZIP for a tax year, built on the PC: logbook, earnings, expenses, home-charging cost for Uber km, a tax summary PDF, receipts and a cover sheet. */
export async function accountantPack(year: number): Promise<{ bytes: Buffer; filename: string }> {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const [tax, log, entries, drives, money$, receipts] = await Promise.all([
    getTaxSummary(year),
    getLogbook(from, to),
    getEarningRows(),
    getAllDrives(),
    getHomeMoney().catch(() => null),
    read<{ filename: string; mime: string; spent_on: string; id: number; category: string }>(
      `select p.filename, p.mime, e.spent_on::text as spent_on, e.id, e.category
         from journal.expense_photos p join journal.expenses e on e.id = p.expense_id
        where e.spent_on between $1 and $2 order by e.spent_on, p.id`,
      [from, to],
    ).catch(() => []),
  ]);
  const files: ZipFile[] = [];
  const add = (name: string, data: Buffer) => files.push({ name, data });

  add(`mileage-logbook-${year}.csv`, Buffer.from(logbookCsv(log), "utf8"));
  add(`mileage-logbook-${year}.pdf`, Buffer.from(await logbookPdf(log)));

  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  const monthEnd = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).toISOString().slice(0, 10);
  add(`earnings-by-month-${year}.csv`, csv([["Month", "Earnings", "Tips", "Total"], ...months.map((m) => { const a = entries.reduce((s, e) => s + share(e, `${m}-01`, monthEnd(m), "amount"), 0); const t = entries.reduce((s, e) => s + share(e, `${m}-01`, monthEnd(m), "tips"), 0); return [m, money(a), money(t), money(a + t)]; }), ["Year", money(tax.earned), money(tax.tips), money(tax.earned + tax.tips)]]));
  add(`expenses-by-category-${year}.csv`, csv([["Category", "Total"], ...tax.expenses.map((e) => [CAT[e.category] ?? e.category, money(e.total)]), ["All", money(tax.expenses.reduce((s, e) => s + e.total, 0))]]));

  const elecPerKm = money$?.basis.elecPerKm ?? 0;
  const uberKm = months.map((m) => drives.filter((d) => d.tag === "uber" && localDay(d.start).startsWith(m)).reduce((s, d) => s + d.km, 0));
  add(`home-charging-for-uber-km-${year}.csv`, csv([["Month", "Uber km", "Electricity cost per km", "Estimated home-charging cost for Uber km"], ...months.map((m, i) => [m, uberKm[i].toFixed(1), elecPerKm.toFixed(4), money(uberKm[i] * elecPerKm)]), ["Year", uberKm.reduce((a, b) => a + b, 0).toFixed(1), elecPerKm.toFixed(4), money(uberKm.reduce((a, b) => a + b, 0) * elecPerKm)]]));

  add(`tax-summary-${year}.pdf`, await simplePdf(`Tax summary ${year}`, [
    { text: `Tax summary ${year}`, bold: true },
    { text: "A record for your accountant. It is not tax advice.", gap: 2 },
    { text: `Total km driven: ${Math.round(tax.totalKm).toLocaleString("en-CA")}`, gap: 14 },
    { text: `Business km (drives tagged Uber): ${Math.round(tax.businessKm).toLocaleString("en-CA")}` },
    { text: `Business share: ${(tax.share * 100).toFixed(1)}%` },
    { text: `Uber earnings: $${money(tax.earned)}`, gap: 10 },
    { text: `Tips: $${money(tax.tips)}` },
    { text: `Earnings with tips: $${money(tax.earned + tax.tips)}` },
    { text: "Expenses by category", bold: true, gap: 14 },
    ...tax.expenses.map((e) => ({ text: `${CAT[e.category] ?? e.category}: $${money(e.total)}` })),
    { text: `Estimated home-charging cost for Uber km: $${money(uberKm.reduce((a, b) => a + b, 0) * elecPerKm)} (${elecPerKm.toFixed(4)} per km, from the dashboard's existing cost per km)`, gap: 10 },
    { text: "Rideshare drivers must register for GST. Confirm what you can deduct with an accountant.", gap: 14 },
  ]));

  let n = 0;
  for (const r of receipts) {
    const f = await readPhoto("expense", r.filename);
    if (!f) continue;
    n++;
    add(`receipts/${r.spent_on}/expense-${r.id}-${CAT[r.category] ?? r.category}-${n}${r.filename.slice(r.filename.lastIndexOf("."))}`, f.data);
  }

  add("00-cover-sheet.pdf", await simplePdf(`Cover sheet ${year}`, [
    { text: `Records for ${year}`, bold: true },
    { text: `Prepared ${new Date().toLocaleDateString("en-CA", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" })} from the owner's own recordings. This is a record for your accountant, not tax advice.`, gap: 2 },
    { text: "What each file is", bold: true, gap: 16 },
    { text: `mileage-logbook-${year}.csv and .pdf: every business trip (drives tagged Uber) with date, times, from, to and km, plus the odometer at the start and end of the year and the business share of all km.`, gap: 4 },
    { text: `earnings-by-month-${year}.csv: Uber earnings and tips by month. An entry typed for several days is spread evenly over those days.`, gap: 4 },
    { text: `expenses-by-category-${year}.csv: expenses typed into the journal, by category.`, gap: 4 },
    { text: `home-charging-for-uber-km-${year}.csv: the Uber km each month times the dashboard's existing electricity cost per km. An estimate, not a bill.`, gap: 4 },
    { text: `tax-summary-${year}.pdf: the totals on one page.`, gap: 4 },
    { text: `receipts/: ${n} receipt photo${n === 1 ? "" : "s"}, in folders named by the date of the expense.`, gap: 4 },
    { text: "Not included: the car payment, insurance and other costs that were not typed in as expenses. Files are stored uncompressed in this ZIP.", gap: 10 },
  ]));

  return { bytes: zip(files), filename: `accountant-pack-${year}.zip` };
}
