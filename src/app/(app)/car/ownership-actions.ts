"use server";

import { revalidatePath } from "next/cache";

import { write } from "@/server/db";
import { removeDocument } from "@/server/ownership";

export type Result = { ok: boolean; message: string };
const refresh = () => revalidatePath("/", "layout");
const day = (s: unknown) => (typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
const num = (s: unknown) => {
  const n = Number(String(s ?? "").replace(/,/g, ""));
  return String(s ?? "").trim() !== "" && Number.isFinite(n) ? n : null;
};

export async function deleteDocument(id: number): Promise<Result> {
  try {
    await removeDocument(id);
    refresh();
    return { ok: true, message: "Removed" };
  } catch (e) {
    console.error("[document delete]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}

export async function addTireSet(name: string, season: string): Promise<Result> {
  const n = name.trim().slice(0, 60);
  if (!n || !["summer", "winter", "all"].includes(season)) return { ok: false, message: "Name the set and pick a season." };
  try {
    await write("insert into journal.tire_sets (name, season) values ($1, $2)", [n, season]);
    refresh();
    return { ok: true, message: "Added" };
  } catch (e) {
    console.error("[tire set]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

export async function deleteTireSet(id: number): Promise<Result> {
  try {
    await write("update journal.tire_sets set deleted_at = now() where id = $1", [id]);
    refresh();
    return { ok: true, message: "Removed" };
  } catch (e) {
    console.error("[tire set delete]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}

export async function addTireEvent(setId: number, kind: string, onDate: string, odometer: string, tread: string, note: string): Promise<Result> {
  const d = day(onDate);
  const odo = num(odometer);
  const mm = num(tread);
  if (!Number.isInteger(setId) || !["on", "off", "tread"].includes(kind) || !d) return { ok: false, message: "Pick what happened and the date." };
  if (kind === "tread" && (mm == null || mm < 0 || mm > 15)) return { ok: false, message: "Enter tread depth from 0 to 15 mm." };
  if (odo != null && (odo < 0 || odo > 999_999)) return { ok: false, message: "That odometer reading is not valid." };
  try {
    await write("insert into journal.tire_events (set_id, kind, on_date, odometer, tread_mm, note) values ($1, $2, $3, $4, $5, $6)", [setId, kind, d, odo, kind === "tread" ? mm : null, note.trim().slice(0, 200) || null]);
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[tire event]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

export async function deleteTireEvent(id: number): Promise<Result> {
  try {
    await write("update journal.tire_events set deleted_at = now() where id = $1", [id]);
    refresh();
    return { ok: true, message: "Removed" };
  } catch (e) {
    console.error("[tire event delete]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}

export async function addChargerNote(place: string, stars: number, note: string): Promise<Result> {
  const p = place.trim().slice(0, 120);
  if (!p) return { ok: false, message: "Which charger?" };
  if (!Number.isInteger(stars) || stars < 0 || stars > 5) return { ok: false, message: "Stars are 1 to 5." };
  const text = note.trim().slice(0, 300);
  if (!stars && !text) return { ok: false, message: "Add stars or a note." };
  try {
    await write("insert into journal.charger_notes (place, stars, note) values ($1, $2, $3)", [p, stars || null, text || null]);
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[charger note]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

export async function deleteChargerNote(id: number): Promise<Result> {
  try {
    await write("update journal.charger_notes set deleted_at = now() where id = $1", [id]);
    refresh();
    return { ok: true, message: "Removed" };
  } catch (e) {
    console.error("[charger note delete]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}
