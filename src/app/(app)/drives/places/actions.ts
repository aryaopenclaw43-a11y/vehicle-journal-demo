"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { cleanPlaceName } from "@/lib/data-doctor";
import { CELL_LAT, CELL_LON, MAX_NAMED, parseDismissed, parseNamedPlaces, STOPS_NEEDED, validCell } from "@/lib/named-places";
import { read, write } from "@/server/db";
import { getSettings } from "@/server/journal-data";
import { carId } from "@/server/live";
import { resetPlacePromptCache } from "@/server/place-prompts";

type Result = { ok: boolean; message: string };

const save = (key: string, value: unknown) =>
  write("insert into journal.settings(key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()", [key, JSON.stringify(value)]);

function refresh() {
  resetPlacePromptCache();
  revalidatePath("/", "layout");
}

const demo = async () => (await cookies()).get("demo")?.value === "1";

/** Names a spot the car keeps arriving at. The position comes from the drives themselves, never from the browser. */
export async function nameThisPlace(cell: string, nameInput: string): Promise<Result> {
  if (await demo()) return { ok: false, message: "Naming places is off in Demo." };
  const name = cleanPlaceName(nameInput);
  if (!validCell(cell)) return { ok: false, message: "Unknown spot." };
  if (!name) return { ok: false, message: "A place name is one line of up to 80 characters." };
  const [gy, gx] = cell.split(",").map(Number);
  const [spot] = await read<{ stops: number; lat: number; lon: number }>(
    `select count(*)::int as stops, avg(p.latitude)::float as lat, avg(p.longitude)::float as lon
       from drives d join positions p on p.id = d.end_position_id
      where d.car_id = $1 and d.end_date is not null and d.end_geofence_id is null and d.distance >= 0.2
        and round(p.latitude / ${CELL_LAT})::int = $2 and round(p.longitude / ${CELL_LON})::int = $3`,
    [carId, gy, gx],
  );
  if (!spot || spot.stops < STOPS_NEEDED) return { ok: false, message: "That spot has not had enough stops yet." };
  try {
    const settings = await getSettings();
    const current = parseNamedPlaces(settings.named_places).filter((place) => place.id !== cell);
    if (current.length >= MAX_NAMED) return { ok: false, message: `You can name up to ${MAX_NAMED} places. Remove one first.` };
    await save("named_places", [...current, { id: cell, name, lat: spot.lat, lon: spot.lon }]);
    refresh();
    return { ok: true, message: `Named “${name}”. It shows by that name in your drives.` };
  } catch (error) {
    console.error("[name this place]", error);
    return { ok: false, message: "Couldn't save that name." };
  }
}

/** "Not now": the spot is not offered again. */
export async function dismissPlacePrompt(cell: string): Promise<Result> {
  if (await demo()) return { ok: false, message: "Naming places is off in Demo." };
  if (!validCell(cell)) return { ok: false, message: "Unknown spot." };
  try {
    const settings = await getSettings();
    await save("dismissed_place_prompts", [...new Set([...parseDismissed(settings.dismissed_place_prompts), cell])].slice(-200));
    refresh();
    return { ok: true, message: "Got it. You will not be asked about this spot again." };
  } catch (error) {
    console.error("[dismiss place prompt]", error);
    return { ok: false, message: "Couldn't save that." };
  }
}

/** Takes a name back: the spot shows as before. It can be offered again. */
export async function removeNamedPlace(id: string): Promise<Result> {
  if (await demo()) return { ok: false, message: "Naming places is off in Demo." };
  if (!validCell(id)) return { ok: false, message: "Unknown place." };
  try {
    const settings = await getSettings();
    const current = parseNamedPlaces(settings.named_places);
    if (!current.some((place) => place.id === id)) return { ok: false, message: "That name is already gone." };
    await save("named_places", current.filter((place) => place.id !== id));
    refresh();
    return { ok: true, message: "Name removed." };
  } catch (error) {
    console.error("[remove named place]", error);
    return { ok: false, message: "Couldn't remove that name." };
  }
}
