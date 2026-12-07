"use server";

import { revalidatePath } from "next/cache";

import { write } from "@/server/db";
import { getOdometer } from "@/server/home";
import { today } from "@/server/journal-data";

export type Result = { ok: boolean; message: string };
export type FormState = Result | null;

const refresh = () => revalidatePath("/", "layout");

/** "Done today" on a service item: records today's date and the odometer. */
export async function markServiceDone(itemId: number): Promise<Result> {
  if (!Number.isInteger(itemId)) return { ok: false, message: "Unknown item." };
  try {
    const odo = await getOdometer();
    await write("insert into journal.service_log (item_id, done_on, odometer_km) values ($1, $2, $3)", [itemId, today(), odo]);
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[service done]", e);
    return { ok: false, message: "Couldn't save. Check that the database is running." };
  }
}

/** Change how often a service item is due, in km, months or both. */
export async function saveServiceInterval(_: FormState, form: FormData): Promise<FormState> {
  const id = Number(form.get("id"));
  const num = (k: string) => {
    const raw = String(form.get(k) ?? "").replace(/[,\s]/g, "");
    return raw === "" ? null : Number(raw);
  };
  const km = num("every_km");
  const months = num("every_months");
  if (!Number.isInteger(id)) return { ok: false, message: "Unknown item." };
  if (km == null && months == null) return { ok: false, message: "Enter km, months, or both." };
  if ((km != null && (!Number.isInteger(km) || km < 100 || km > 200_000)) || (months != null && (!Number.isInteger(months) || months < 1 || months > 120)))
    return { ok: false, message: "Use whole numbers: km from 100 to 200,000, months from 1 to 120." };
  try {
    await write("update journal.service_items set every_km = $2, every_months = $3 where id = $1", [id, km, months]);
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[service interval]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

/** A quick note from the quick-add sheet. */
export async function addNote(_: FormState, form: FormData): Promise<FormState> {
  const body = String(form.get("body") ?? "").trim();
  if (!body) return { ok: false, message: "Write something first." };
  if (body.length > 2000) return { ok: false, message: "Keep notes under 2,000 characters." };
  try {
    await write("insert into journal.notes (body) values ($1)", [body]);
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[note]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

export async function deleteNote(id: number): Promise<Result> {
  if (!Number.isInteger(id)) return { ok: false, message: "Unknown note." };
  try {
    await write("delete from journal.notes where id = $1", [id]);
    refresh();
    return { ok: true, message: "Removed" };
  } catch (e) {
    console.error("[note delete]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}

const KEYS = ["battery", "motivation", "outage", "night", "checklist", "diary", "rings", "attention", "trip", "today", "weather", "map", "tomorrow", "money", "month", "service", "flow", "notes", "questions", "memory", "highland", "recap", "yearring", "vitals", "chargeby", "since-visit", "meter", "trip-meters", "shift-plan", "highway-signs"];

/** Home card order and hidden cards, kept in journal.settings as "home_layout". The battery card can never be hidden. */
export async function saveHomeLayout(layout: { order: string[]; hidden: string[]; smart?: boolean }): Promise<Result> {
  const order = layout.order.filter((k, i, a) => KEYS.includes(k) && a.indexOf(k) === i);
  const hidden = layout.hidden.filter((k, i, a) => KEYS.includes(k) && k !== "battery" && a.indexOf(k) === i);
  try {
    await write(
      `insert into journal.settings (key, value) values ('home_layout', $1::jsonb)
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      // v 3 is the Showroom Home. An order saved for an older Home is not carried over.
      [JSON.stringify({ v: 3, order, hidden, smart: layout.smart === true })],
    );
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[home layout]", e);
    return { ok: false, message: "Couldn't save the layout." };
  }
}
