import "server-only";

import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from "pdf-lib";

import { csvCell } from "@/lib/csv-cell";

import { read } from "./db";
import { getDailyKm, getSettings, TZ } from "./journal-data";
import { carId } from "./live";
import { placeFinder } from "./sessions";

export type LogRow = { date: string; start: string; end: string; from: string; to: string; km: number; purpose: string };

const fmtTime = (d: Date) => d.toLocaleTimeString("en-CA", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });

/** Business (Uber) drives and period totals, for the CRA logbook. */
export async function getLogbook(from: string, to: string) {
  const [settings, rows, days, [odo]] = await Promise.all([
    getSettings(),
    read<{
      start: Date;
      end: Date;
      km: number;
      slat: number | null;
      slon: number | null;
      elat: number | null;
      elon: number | null;
      splace: string | null;
      eplace: string | null;
    }>(
      `select d.start_date as start, d.end_date as end, d.distance::float as km,
              sp.latitude::float as slat, sp.longitude::float as slon, ep.latitude::float as elat, ep.longitude::float as elon,
              nullif(concat_ws(', ', nullif(concat_ws(' ', sa.house_number, sa.road), ''), sa.city), '') as splace,
              nullif(concat_ws(', ', nullif(concat_ws(' ', ea.house_number, ea.road), ''), ea.city), '') as eplace
         from drives d
         join journal.drive_tags t on t.drive_id = d.id and t.tag = 'uber'
         left join positions sp on sp.id = d.start_position_id
         left join positions ep on ep.id = d.end_position_id
         left join addresses sa on sa.id = d.start_address_id
         left join addresses ea on ea.id = d.end_address_id
        where d.car_id = $1 and (d.start_date at time zone 'utc' at time zone $4)::date between $2::date and $3::date
        order by d.start_date`,
      [carId, from, to, TZ],
    ),
    getDailyKm(),
    read<{ first: number | null; last: number | null }>(
      `select min(start_km)::float as first, max(end_km)::float as last from drives
        where car_id = $1 and (start_date at time zone 'utc' at time zone $4)::date between $2::date and $3::date`,
      [carId, from, to, TZ],
    ),
  ]);
  const place = placeFinder(settings);
  const entries: LogRow[] = rows.map((r) => ({
    date: r.start.toLocaleDateString("en-CA", { timeZone: TZ }),
    start: fmtTime(r.start),
    end: fmtTime(r.end),
    from: place(r.slat, r.slon) ?? r.splace ?? "Unknown",
    to: place(r.elat, r.elon) ?? r.eplace ?? "Unknown",
    km: Math.round(r.km * 10) / 10,
    purpose: "Uber rideshare",
  }));
  const totalKm = days.filter((d) => d.day >= from && d.day <= to).reduce((s, d) => s + d.recorded + d.unrecorded, 0);
  const businessKm = entries.reduce((s, e) => s + e.km, 0);
  return {
    from,
    to,
    entries,
    businessKm,
    totalKm,
    share: totalKm > 0 ? businessKm / totalKm : 0,
    odometerStart: odo?.first ?? null,
    odometerEnd: odo?.last ?? null,
  };
}
export type Logbook = Awaited<ReturnType<typeof getLogbook>>;

export function logbookCsv(l: Logbook) {
  const lines = [
    ["Date", "Start time", "End time", "From", "To", "Km", "Purpose"].join(","),
    ...l.entries.map((e) => [e.date, e.start, e.end, e.from, e.to, e.km.toFixed(1), e.purpose].map(csvCell).join(",")),
    "",
    ["Business km", l.businessKm.toFixed(1)].join(","),
    ["Total km in period", l.totalKm.toFixed(0)].join(","),
    ["Business share", `${(l.share * 100).toFixed(1)}%`].join(","),
    ["Odometer at start", l.odometerStart?.toFixed(0) ?? ""].join(","),
    ["Odometer at end", l.odometerEnd?.toFixed(0) ?? ""].join(","),
    csvCell("Rideshare drivers must register for GST. Confirm deductions with an accountant."),
  ];
  return `﻿${lines.join("\r\n")}\r\n`; // BOM so Excel reads UTF-8
}

const INK = rgb(0.1, 0.12, 0.16);
const MUTE = rgb(0.42, 0.46, 0.52);
const LINE = rgb(0.85, 0.87, 0.9);
// Standard PDF fonts only cover basic Latin, so strip anything else.
const ascii = (s: string) => s.normalize("NFKD").replace(/[^\x20-\x7E]/g, "");

export async function logbookPdf(l: Logbook) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Business km logbook ${l.from} to ${l.to}`);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const L = 48;
  const R = 612 - 48;
  const cols = { date: L, start: L + 70, end: L + 112, from: L + 154, to: L + 300, km: R - 70, purpose: R };
  let page: PDFPage = pdf.addPage([612, 792]);
  let y = 792 - 56;

  const text = (s: string, x: number, size = 9.5, font: PDFFont = regular, color = INK) => page.drawText(ascii(s), { x, y, size, font, color });
  const right = (s: string, xr: number, size = 9.5, font: PDFFont = regular, color = INK) =>
    page.drawText(ascii(s), { x: xr - font.widthOfTextAtSize(ascii(s), size), y, size, font, color });
  const fit = (s: string, width: number, size = 9.5) => {
    let t = ascii(s);
    while (t.length > 3 && regular.widthOfTextAtSize(t, size) > width) t = `${t.slice(0, -2)}`;
    return t === ascii(s) ? t : `${t.trimEnd()}.`;
  };
  const header = () => {
    text("Date", cols.date, 8.5, bold, MUTE);
    text("Start", cols.start, 8.5, bold, MUTE);
    text("End", cols.end, 8.5, bold, MUTE);
    text("From", cols.from, 8.5, bold, MUTE);
    text("To", cols.to, 8.5, bold, MUTE);
    right("Km", cols.km, 8.5, bold, MUTE);
    right("Purpose", cols.purpose, 8.5, bold, MUTE);
    y -= 7;
    page.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: 0.6, color: LINE });
    y -= 14;
  };

  text("Business km logbook", L, 20, bold);
  y -= 20;
  text(`${l.from} to ${l.to}. Tesla Model 3, rideshare (Uber).`, L, 11, regular, MUTE);
  y -= 30;
  text(`Business km: ${l.businessKm.toFixed(1)}`, L, 11, bold);
  text(`Total km: ${l.totalKm.toFixed(0)}`, L + 170, 11);
  text(`Business share: ${(l.share * 100).toFixed(1)}%`, L + 300, 11);
  y -= 16;
  text(
    `Odometer at start: ${l.odometerStart?.toFixed(0) ?? "-"} km. At end: ${l.odometerEnd?.toFixed(0) ?? "-"} km.`,
    L,
    9.5,
    regular,
    MUTE,
  );
  y -= 28;
  header();

  if (!l.entries.length) {
    text("No drives tagged Uber in this period.", L, 10, regular, MUTE);
    y -= 16;
  }
  for (const e of l.entries) {
    if (y < 70) {
      page = pdf.addPage([612, 792]);
      y = 792 - 56;
      header();
    }
    text(e.date, cols.date);
    text(e.start, cols.start);
    text(e.end, cols.end);
    text(fit(e.from, cols.to - cols.from - 8), cols.from);
    text(fit(e.to, cols.km - 40 - cols.to), cols.to);
    right(e.km.toFixed(1), cols.km);
    right(e.purpose, cols.purpose);
    y -= 15;
  }

  y = Math.max(y - 16, 48);
  if (y < 70) {
    page = pdf.addPage([612, 792]);
    y = 792 - 56;
  }
  text("Rideshare drivers must register for GST. Confirm deductions with an accountant.", L, 9.5, bold, INK);
  y -= 13;
  text("Distances come from the car's logger (TeslaMate). Total km includes distance the logger missed, from the odometer.", L, 8.5, regular, MUTE);

  return pdf.save();
}
