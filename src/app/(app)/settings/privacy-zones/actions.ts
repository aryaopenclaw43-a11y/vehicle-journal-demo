"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { cleanZoneName, MAX_ZONES, newZoneId, parseZones, validPosition, validRadius } from "@/lib/privacy-zones";
import { write } from "@/server/db";
import { getSettings } from "@/server/journal-data";
import { resolveSource } from "@/server/privacy-zones";

type Result = { ok: boolean; message: string };

const save = (zones: unknown) =>
  write("insert into journal.settings(key, value) values ('privacy_zones', $1::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()", [JSON.stringify(zones)]);
const refresh = () => revalidatePath("/", "layout");
const demo = async () => (await cookies()).get("demo")?.value === "1";

/** Adds a circle. Home, School, a named place and the car's last position are resolved on the server; only "manual" takes coordinates from the form. */
export async function addZone(source: string, nameInput: string, radiusInput: number, latInput?: number, lonInput?: number): Promise<Result> {
  if (await demo()) return { ok: false, message: "Privacy zones are off in Demo." };
  const name = cleanZoneName(nameInput);
  if (!name) return { ok: false, message: "A zone name is one line of up to 40 characters." };
  if (!validRadius(radiusInput)) return { ok: false, message: "The radius is a whole number of metres from 50 to 1,000." };
  try {
    const centre = source === "manual" ? { lat: latInput, lon: lonInput } : await resolveSource(source);
    if (!centre || !validPosition(centre.lat, centre.lon)) return { ok: false, message: source === "manual" ? "Enter a latitude and longitude." : "That place has no recorded position." };
    const zones = parseZones((await getSettings()).privacy_zones);
    if (zones.length >= MAX_ZONES) return { ok: false, message: `You can keep ${MAX_ZONES} zones. Remove one first.` };
    await save([...zones, { id: newZoneId(zones), name, lat: Number((centre.lat as number).toFixed(6)), lon: Number((centre.lon as number).toFixed(6)), radius: radiusInput }]);
    refresh();
    return { ok: true, message: `“${name}” is protected. Posters and keepsakes start and end trails at its edge.` };
  } catch (error) {
    console.error("[privacy zone add]", error);
    return { ok: false, message: "Couldn't save that zone." };
  }
}

export async function removeZone(id: string): Promise<Result> {
  if (await demo()) return { ok: false, message: "Privacy zones are off in Demo." };
  try {
    const zones = parseZones((await getSettings()).privacy_zones);
    if (!zones.some((z) => z.id === id)) return { ok: false, message: "That zone is already gone." };
    await save(zones.filter((z) => z.id !== id));
    refresh();
    return { ok: true, message: "Zone removed." };
  } catch (error) {
    console.error("[privacy zone remove]", error);
    return { ok: false, message: "Couldn't remove that zone." };
  }
}
