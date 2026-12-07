import "server-only";

import { join } from "node:path";
import sharp from "sharp";

import { money } from "@/lib/format";
import { calendarPdf, type CalendarPicture, type PrintSheet, sheetPdf } from "@/lib/print-templates";
import { getBattery } from "./battery";
import { getCareLog, getChecklist, careLabel } from "./care";
import { getServiceTimeline } from "./car-history";
import { chargeCost, getCharges, getCostBook, getPrices, today, TZ } from "./journal-data";
import { windowStickerFacts } from "./window-sticker";

export async function windowSticker() {
  const facts = await windowStickerFacts();
  return sheetPdf({
    title: "Model 3 window sticker",
    subtitle: "Owner's label | Tesla Model 3 Highland",
    sections: [
      { heading: "From the Journal", lines: facts.map(([label, value]) => `${label}: ${value}`) },
      { heading: "About these figures", lines: ["These are the owner's Journal readings and estimates. This is an unofficial label."] },
    ],
  });
}

export async function chargingReceipt(id: number) {
  const [charges, prices, book] = await Promise.all([getCharges(), getPrices(), getCostBook()]);
  const charge = charges.find((row) => row.id === id);
  if (!charge) return null;
  const cost = chargeCost(charge, prices, book);
  const key = cost.source === "landlord rate" ? "landlord" : "fast";
  const missing = (cost.source === "landlord rate" || cost.source === "default fast rate") && prices.on(key, charge.day) == null;
  const start = charge.start.toLocaleString("en-CA", { dateStyle: "long", timeStyle: "short", timeZone: TZ });
  return sheetPdf({ title: "Charging session receipt", subtitle: `Session ${id} | ${start} Demo region time`, sections: [
    { heading: "Session", lines: [charge.place ?? "Location not recorded", `${charge.kind} | ${charge.minutes} minutes`,
      `${charge.used.toFixed(1)} kWh drawn | ${charge.added.toFixed(1)} kWh added`, `Battery ${charge.startPct ?? "unknown"}% to ${charge.endPct ?? "unknown"}%`] },
    { heading: "Journal cost", lines: [missing ? "Price unavailable" : `${money(cost.cost, true)} CAD | ${cost.source === "entered" ? "Amount entered in the Journal" : `Estimate from ${cost.source}`}`, "For personal records. A provider-issued receipt is separate."] },
  ] });
}

export async function serviceVisit() {
  const [care, service, checklist] = await Promise.all([getCareLog(), getServiceTimeline(), getChecklist()]);
  const due = service.items.filter((item) => item.kind === "due" && service.odometer != null && item.km <= service.odometer);
  const dated = service.monthsOnly.filter((item) => item.due <= today());
  const issues = [...due.map((item) => item.label), ...dated.map((item) => `${item.label} | due ${item.due}`),
    ...(checklist?.items.filter((item) => !item.done).map((item) => item.label) ?? [])];
  return sheetPdf({ title: "Service visit sheet", subtitle: `Prepared ${today()} | Tesla Model 3`, sections: [
    { heading: "Vehicle", lines: [service.odometer == null ? "Odometer unavailable" : `${Math.round(service.odometer).toLocaleString("en-CA")} km recorded`] },
    { heading: "Open checklist and overdue items", lines: issues.length ? issues.slice(0, 8) : ["No open items in the service records."] },
    { heading: "Recent owner notes", lines: care.filter((item) => item.note).slice(0, 4).map((item) => `${item.done_on} | ${careLabel(item.kind)} | ${item.note?.slice(0, 280)}`).concat(care.some((item) => item.note) ? [] : ["No care notes saved."]) },
  ] });
}

export function listingSheet({ odometer, health, serviceCount, chargeCount }: {
  odometer: number | null; health: number | null; serviceCount: number; chargeCount: number;
}): PrintSheet {
  const facts = [
    odometer != null && odometer > 0 ? `${Math.round(odometer).toLocaleString("en-CA")} km recorded on the odometer.` : "Odometer reading unavailable.",
    health == null ? "Battery health estimate unavailable." : `Estimated battery health: ${health.toFixed(1)}% of first measured full-charge range.`,
    `${serviceCount} logged service ${serviceCount === 1 ? "entry" : "entries"} and ${chargeCount} recorded charging ${chargeCount === 1 ? "session" : "sessions"}.`,
  ];
  return { title: "For sale | Tesla Model 3", subtitle: "Listing draft from the car's recorded history", sections: [
    { heading: "Listing copy", lines: [`Tesla Model 3 with Journal records for charging and maintenance. ${facts.join(" ")}`] },
    { heading: "For the seller to complete", lines: ["Asking price: ____________________", "Contact: ________________________", "Condition and included equipment: __________________________________________"] },
  ] };
}

export async function forSaleListing() {
  const [battery, service, charges] = await Promise.all([getBattery(), getServiceTimeline(), getCharges()]);
  return sheetPdf(listingSheet({ odometer: battery.odometer, health: battery.health,
    serviceCount: service.items.filter((item) => item.kind === "done").length, chargeCount: charges.length }));
}

const pictures = Array.from({ length: 12 }, () => ["demo-960", "Fictional vehicle illustration"] as const);

export async function wallCalendar() {
  const year = Number(today().slice(0, 4)) + 1;
  const photos: (CalendarPicture | null)[] = await Promise.all(pictures.map(async ([file, label]) => {
    try {
      const jpeg = await sharp(join(process.cwd(), "public", "scenes", `${file}.webp`)).resize(1032, 540, { fit: "cover", position: "attention" }).jpeg({ quality: 84 }).toBuffer();
      return { jpeg, label };
    } catch {
      return null;
    }
  }));
  return { bytes: await calendarPdf(year, photos), year };
}
