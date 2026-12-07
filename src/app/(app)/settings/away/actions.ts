"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { cleanNote, dayPlus, MAX_RANGES, newAwayId, parseAway, validDay } from "@/lib/away-mode";
import { write } from "@/server/db";
import { getSettings, today } from "@/server/journal-data";

type Result = { ok: boolean; message: string };

const save = (ranges: unknown) =>
  write("insert into journal.settings(key, value) values ('away_days', $1::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()", [JSON.stringify(ranges)]);
const refresh = () => revalidatePath("/", "layout");
const demo = async () => (await cookies()).get("demo")?.value === "1";

/** Marks a range of dates as away. Past dates and dates up to a year ahead are accepted. */
export async function addAway(from: string, to: string, noteInput: string): Promise<Result> {
  if (await demo()) return { ok: false, message: "Away mode is off in Demo." };
  if (!validDay(from) || !validDay(to)) return { ok: false, message: "Choose a first and a last date." };
  if (from > to) return { ok: false, message: "The last date comes before the first." };
  if (to > dayPlus(today(), 366)) return { ok: false, message: "Away dates can be at most a year ahead." };
  if (Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) > 400) return { ok: false, message: "An away stretch can be at most 400 days." };
  try {
    const ranges = parseAway((await getSettings()).away_days);
    if (ranges.length >= MAX_RANGES) return { ok: false, message: `You can keep ${MAX_RANGES} away stretches. Remove one first.` };
    await save([...ranges, { id: newAwayId(ranges), from, to, note: cleanNote(noteInput) }]);
    refresh();
    return { ok: true, message: "Marked as away." };
  } catch (error) {
    console.error("[away add]", error);
    return { ok: false, message: "Couldn't save those dates." };
  }
}

export async function removeAway(id: string): Promise<Result> {
  if (await demo()) return { ok: false, message: "Away mode is off in Demo." };
  try {
    const ranges = parseAway((await getSettings()).away_days);
    if (!ranges.some((r) => r.id === id)) return { ok: false, message: "That stretch is already gone." };
    await save(ranges.filter((r) => r.id !== id));
    refresh();
    return { ok: true, message: "Away dates removed." };
  } catch (error) {
    console.error("[away remove]", error);
    return { ok: false, message: "Couldn't remove those dates." };
  }
}
