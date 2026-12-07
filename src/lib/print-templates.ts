import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from "pdf-lib";

const paper = [612, 792] as const;
const ink = rgb(0.11, 0.15, 0.16);
const muted = rgb(0.35, 0.39, 0.39);
const line = rgb(0.78, 0.8, 0.77);
const accent = rgb(0.23, 0.34, 0.30);

function pdfText(value: string) {
  return value.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[−–—]/g, "-")
    .normalize("NFKD").replace(/[^\x20-\x7e\r\n]/g, "");
}

function wrap(value: string, font: PDFFont, size: number, width: number) {
  const rows: string[] = [];
  for (const paragraph of pdfText(value).split(/\r?\n/)) {
    let row = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = row ? `${row} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) { row = next; continue; }
      if (row) rows.push(row);
      row = "";
      for (const char of word) {
        if (font.widthOfTextAtSize(row + char, size) > width) { rows.push(row); row = ""; }
        row += char;
      }
    }
    rows.push(row);
  }
  return rows;
}

async function makeDocument(title: string) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setCreator("Model 3 Journal");
  return { pdf, regular: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold) };
}

function rule(page: PDFPage, y: number) {
  page.drawLine({ start: { x: 48, y }, end: { x: 564, y }, color: line, thickness: 0.8 });
}

export type PrintSheet = { title: string; subtitle: string; sections: { heading: string; lines: string[] }[] };

export async function postcardPdf({ png, day, temperature, stamp, diary }: {
  png: ArrayBuffer; day: string; temperature: string; stamp: string; diary: string[];
}) {
  const { pdf, regular, bold } = await makeDocument(`Journal postcard ${day}`);
  const front = pdf.addPage([432, 288]);
  const image = await pdf.embedPng(png);
  front.drawImage(image, { x: 0, y: 0, width: 432, height: 288 });
  const back = pdf.addPage([432, 288]);
  back.drawText("POSTCARD", { x: 24, y: 253, size: 15, font: bold, color: ink });
  back.drawText(pdfText(`${day} | ${temperature}`), { x: 24, y: 232, size: 10, font: regular, color: muted });
  back.drawLine({ start: { x: 260, y: 222 }, end: { x: 260, y: 30 }, thickness: 0.75, color: line });
  const lines = diary.flatMap((text) => wrap(text, regular, 10, 218));
  for (const [index, text] of lines.slice(0, 16).entries()) back.drawText(text, { x: 24, y: 207 - 11 * index, size: 10, font: regular, color: ink });
  back.drawRectangle({ x: 280, y: 162, width: 128, height: 62, borderWidth: 1, borderColor: accent });
  back.drawText("JOURNAL PASSPORT", { x: 289, y: 208, size: 8, font: bold, color: accent });
  for (const [index, text] of wrap(stamp, regular, 9, 110).slice(0, 3).entries()) back.drawText(text, { x: 289, y: 192 - index * 10, size: 9, font: regular, color: ink });
  for (const y of [120, 96, 72]) back.drawLine({ start: { x: 280, y }, end: { x: 408, y }, thickness: 0.6, color: line });
  return pdf.save();
}

export async function sheetPdf({ title, subtitle, sections }: PrintSheet) {
  const { pdf, regular, bold } = await makeDocument(title);
  const page = pdf.addPage([...paper]);
  const text = (value: string, y: number, size: number, font = regular, color = ink) => page.drawText(pdfText(value), { x: 48, y, size, font, color });
  text("MODEL 3 JOURNAL", 744, 9, bold, accent);
  text(title, 706, 29, bold);
  text(subtitle, 682, 11, regular, muted);
  rule(page, 663);
  let y = 635;
  for (const section of sections) {
    if (y < 110) break;
    text(section.heading, y, 15, bold, accent);
    y -= 23;
    const rows = section.lines.flatMap((row) => wrap(row, regular, 11, 516));
    for (const [index, row] of rows.entries()) {
      if (y < 105) { text("More details are available in the Journal.", y, 10, regular, muted); break; }
      text(row, y, 11);
      y -= index === rows.length - 1 ? 15 : 17;
    }
    y -= 19;
  }
  rule(page, 60);
  text("Prepared from records in the Model 3 Journal.", 43, 9, regular, muted);
  return pdf.save();
}

export type CalendarPicture = { jpeg: Uint8Array; label: string };

export async function calendarPdf(year: number, pictures: readonly (CalendarPicture | null)[]) {
  const { pdf, regular, bold } = await makeDocument(`${year} wall calendar`);
  const imageCache = new Map<CalendarPicture, Awaited<ReturnType<typeof pdf.embedJpg>>>();
  for (let month = 0; month < 12; month++) {
    const date = new Date(Date.UTC(year, month, 1));
    const label = date.toLocaleDateString("en-CA", { month: "long", timeZone: "UTC" });
    const page = pdf.addPage([...paper]);
    page.drawText(`${label} ${year}`, { x: 48, y: 723, size: 32, font: bold, color: ink });
    const picture = pictures[month];
    if (picture) {
      let image = imageCache.get(picture);
      if (!image) { image = await pdf.embedJpg(picture.jpeg); imageCache.set(picture, image); }
      const size = image.scaleToFit(516, 270);
      page.drawImage(image, { ...size, x: (paper[0] - size.width) / 2, y: 429 + (270 - size.height) / 2 });
      page.drawText(pdfText(picture.label), { x: 48, y: 410, size: 9, font: regular, color: muted });
    }
    const column = 516 / 7;
    const mondayOffset = (date.getUTCDay() + 6) % 7;
    const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    for (const [i, weekday] of ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].entries()) {
      page.drawText(weekday, { x: 56 + i * column, y: 384, size: 9, font: bold, color: accent });
    }
    for (let i = 0; i < 42; i++) {
      const x = 48 + (i % 7) * column;
      const y = 372 - (Math.floor(i / 7) + 1) * 46;
      page.drawRectangle({ x, y, width: column, height: 46, borderColor: line, borderWidth: 0.5 });
      const day = i - mondayOffset + 1;
      if (day >= 1 && day <= count) page.drawText(String(day), { x: x + 8, y: y + 30, size: 11, font: bold, color: ink });
    }
    page.drawText("MODEL 3 JOURNAL", { x: 48, y: 50, size: 9, font: bold, color: accent });
  }
  return pdf.save();
}
