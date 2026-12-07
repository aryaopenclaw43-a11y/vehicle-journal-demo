"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { cleanMeterName, MAX_METERS, newMeterId, parseMeters } from "@/lib/trip-meters";
import { write } from "@/server/db";
import { getSettings } from "@/server/journal-data";

type Result = { ok: boolean; message: string };

const save = (meters: unknown) =>
  write("insert into journal.settings(key, value) values ('trip_meters', $1::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()", [JSON.stringify(meters)]);
const refresh = () => revalidatePath("/", "layout");
const demo = async () => (await cookies()).get("demo")?.value === "1";

/** Starts a new meter counting from now. */
export async function startMeter(nameInput: string): Promise<Result> {
  if (await demo()) return { ok: false, message: "Trip meters are off in Demo." };
  const name = cleanMeterName(nameInput);
  if (!name) return { ok: false, message: "A meter name is one line of up to 40 characters." };
  try {
    const meters = parseMeters((await getSettings()).trip_meters);
    if (meters.length >= MAX_METERS) return { ok: false, message: `You can keep ${MAX_METERS} trip meters. Delete one first.` };
    await save([...meters, { id: newMeterId(meters), name, start: new Date().toISOString() }]);
    refresh();
    return { ok: true, message: `Started “${name}”.` };
  } catch (error) {
    console.error("[trip meter start]", error);
    return { ok: false, message: "Couldn't start that meter." };
  }
}

/** Resets a meter: it counts again from now. */
export async function resetMeter(id: string): Promise<Result> {
  if (await demo()) return { ok: false, message: "Trip meters are off in Demo." };
  try {
    const meters = parseMeters((await getSettings()).trip_meters);
    if (!meters.some((m) => m.id === id)) return { ok: false, message: "That meter is already gone." };
    await save(meters.map((m) => (m.id === id ? { ...m, start: new Date().toISOString() } : m)));
    refresh();
    return { ok: true, message: "Meter reset. It counts from now." };
  } catch (error) {
    console.error("[trip meter reset]", error);
    return { ok: false, message: "Couldn't reset that meter." };
  }
}

export async function deleteMeter(id: string): Promise<Result> {
  if (await demo()) return { ok: false, message: "Trip meters are off in Demo." };
  try {
    const meters = parseMeters((await getSettings()).trip_meters);
    if (!meters.some((m) => m.id === id)) return { ok: false, message: "That meter is already gone." };
    await save(meters.filter((m) => m.id !== id));
    refresh();
    return { ok: true, message: "Meter deleted." };
  } catch (error) {
    console.error("[trip meter delete]", error);
    return { ok: false, message: "Couldn't delete that meter." };
  }
}
