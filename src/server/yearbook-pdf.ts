import "server-only";

import { PDFDocument, type PDFFont, rgb, StandardFonts } from "pdf-lib";

import { getAllDrives, localDay } from "./drive-data";
import { read } from "./db";
import { getCharges, TZ } from "./journal-data";
import { getEarningRows, share } from "./uber";
import { readPhoto } from "./uploads";

const INK = rgb(0.1, 0.12, 0.16);
const MUTE = rgb(0.42, 0.46, 0.52);
const LINE = rgb(0.85, 0.87, 0.9);
const ACC = rgb(0.55, 0.42, 0.18);
const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, "").trim();

/** The year book: totals, month bars, records and up to four of the year's photos. Standard fonts, so text stays ASCII. */
export async function yearbookPdf(year: number): Promise<{ bytes: Uint8Array; filename: string }> {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const [all, charges, entries, photos] = await Promise.all([
    getAllDrives(),
    getCharges(),
    getEarningRows(),
    read<{ filename: string; start_date: Date }>("select p.filename, d.start_date from journal.drive_photos p join drives d on d.id = p.drive_id order by d.start_date").catch(() => []),
  ]);
  const ds = all.filter((d) => localDay(d.start) >= from && localDay(d.start) <= to && d.km >= 0.2);
  const km = ds.reduce((s, d) => s + d.km, 0);
  const kwh = charges.filter((c) => c.day >= from && c.day <= to).reduce((s, c) => s + c.added, 0);
  const uber = entries.reduce((s, e) => s + share(e, from, to, "amount") + share(e, from, to, "tips"), 0);
  const byMonth = Array.from({ length: 12 }, (_, i) => ds.filter((d) => Number(localDay(d.start).slice(5, 7)) === i + 1).reduce((s, d) => s + d.km, 0));
  const longest = [...ds].sort((a, b) => b.km - a.km)[0];
  const coldest = ds.filter((d) => d.temp != null).sort((a, b) => (a.temp as number) - (b.temp as number))[0];
  const leanest = ds.filter((d) => d.whKm != null && d.km >= 3).sort((a, b) => (a.whKm as number) - (b.whKm as number))[0];
  const fastest = [...ds].filter((d) => d.speedMax != null).sort((a, b) => (b.speedMax as number) - (a.speedMax as number))[0];

  const pdf = await PDFDocument.create();
  pdf.setTitle(`Model 3 year book ${year}`);
  pdf.setCreator("Model 3 journal");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([612, 792]);
  const L = 56;
  const R = 556;
  let y = 792 - 64;
  const text = (s: string, x = L, size = 11, font: PDFFont = regular, color = INK) => page.drawText(ascii(s), { x, y, size, font, color });
  const day = (d: { start: Date }) => d.start.toLocaleDateString("en-CA", { timeZone: TZ, month: "short", day: "numeric" });

  text(`${year}`, L, 40, bold, ACC);
  y -= 30;
  text("The year with the Model 3", L, 16, bold);
  y -= 34;
  for (const [label, value] of [["Distance", `${Math.round(km).toLocaleString("en-CA")} km`], ["Drives", String(ds.length)], ["Energy charged", `${Math.round(kwh)} kWh`], ["Uber earnings entered", `$${Math.round(uber).toLocaleString("en-CA")}`]] as const) {
    text(label, L, 11, regular, MUTE);
    text(value, L + 170, 15, bold);
    y -= 24;
  }
  y -= 8;
  page.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: 0.6, color: LINE });
  y -= 22;
  text("Kilometres by month", L, 12, bold);
  y -= 8;
  const top = y;
  const h = 90;
  const max = Math.max(...byMonth, 1);
  const w = (R - L) / 12;
  byMonth.forEach((v, i) => {
    page.drawRectangle({ x: L + i * w + 4, y: top - h, width: w - 8, height: Math.max(1, (v / max) * h), color: ACC, opacity: v ? 1 : 0.2 });
    page.drawText("JFMAMJJASOND"[i], { x: L + i * w + w / 2 - 3, y: top - h - 12, size: 8, font: regular, color: MUTE });
  });
  y = top - h - 36;
  text("Records", L, 12, bold);
  y -= 18;
  for (const line of [
    longest && `Longest drive: ${longest.km.toFixed(1)} km on ${day(longest)}`,
    coldest && coldest.temp != null && `Coldest drive: ${Math.round(coldest.temp)} C on ${day(coldest)}`,
    leanest && leanest.whKm != null && `Most efficient drive: ${Math.round(leanest.whKm)} Wh/km on ${day(leanest)}`,
    fastest && fastest.speedMax != null && `Top speed: ${Math.round(fastest.speedMax)} km/h on ${day(fastest)}`,
  ]) {
    if (!line) continue;
    text(line, L, 11);
    y -= 17;
  }
  if (!ds.length) text("No drives were recorded this year.", L, 11, regular, MUTE);

  // Up to four of the year's photos (JPEG or PNG only), spread across the year.
  const inYear = photos.filter((p) => localDay(p.start_date) >= from && localDay(p.start_date) <= to);
  const pick = inYear.length <= 4 ? inYear : [0, 1, 2, 3].map((i) => inYear[Math.floor((i * inYear.length) / 4)]);
  let n = 0;
  y -= 14;
  for (const p of pick) {
    const f = await readPhoto("drive", p.filename);
    if (!f || (f.mime !== "image/jpeg" && f.mime !== "image/png")) continue;
    try {
      const img = f.mime === "image/jpeg" ? await pdf.embedJpg(f.data) : await pdf.embedPng(f.data);
      const size = img.scaleToFit(115, 115);
      const x = L + n * 125;
      if (y - 120 < 40) break;
      page.drawImage(img, { x, y: y - size.height, width: size.width, height: size.height });
      n++;
    } catch {
      /* skip a photo that cannot be embedded */
    }
  }
  if (n > 0) text("", L, 8);
  page.drawText("From the owner's own recordings. Photos stay on this PC.", { x: L, y: 36, size: 8.5, font: regular, color: MUTE });
  return { bytes: await pdf.save(), filename: `model3-year-${year}.pdf` };
}
