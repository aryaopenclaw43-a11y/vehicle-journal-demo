import "server-only";

import { CELL_LAT, CELL_LON } from "@/lib/named-places";
import { type DriveFeatures, suggestFor, type Suggestion, type Tag } from "@/lib/tag-suggestions";

import { read } from "./db";
import { getSettings, TZ } from "./journal-data";
import { carId } from "./live";
import { placeFinder } from "./place-finder";

type Row = {
  id: number; start: Date; km: number; tag: Tag | null; source: "manual" | "auto" | null; weekend: boolean; minutes: number;
  sg: number | null; sx: number | null; eg: number | null; ex: number | null;
  slat: number | null; slon: number | null; elat: number | null; elon: number | null; splace: string | null; eplace: string | null;
};
export type SuggestedDrive = Suggestion & { when: string; km: number; from: string; to: string };

const cell = (gy: number | null, gx: number | null) => (gy == null || gx == null ? null : `${gy},${gx}`);

async function loadRows(): Promise<Row[]> {
  return read<Row>(
    `select d.id, d.start_date as start, d.distance::float as km, t.tag, t.source,
            extract(dow from (d.start_date at time zone 'UTC' at time zone $2)) in (0, 6) as weekend,
            (extract(hour from (d.start_date at time zone 'UTC' at time zone $2)) * 60 + extract(minute from (d.start_date at time zone 'UTC' at time zone $2)))::float as minutes,
            round(sp.latitude / ${CELL_LAT})::int as sg, round(sp.longitude / ${CELL_LON})::int as sx,
            round(ep.latitude / ${CELL_LAT})::int as eg, round(ep.longitude / ${CELL_LON})::int as ex,
            sp.latitude::float as slat, sp.longitude::float as slon, ep.latitude::float as elat, ep.longitude::float as elon,
            coalesce(sgf.name, sa.name, nullif(concat_ws(' ', sa.house_number, sa.road), ''), sa.city) as splace,
            coalesce(egf.name, ea.name, nullif(concat_ws(' ', ea.house_number, ea.road), ''), ea.city) as eplace
       from drives d
       left join positions sp on sp.id = d.start_position_id left join positions ep on ep.id = d.end_position_id
       left join addresses sa on sa.id = d.start_address_id left join addresses ea on ea.id = d.end_address_id
       left join geofences sgf on sgf.id = d.start_geofence_id left join geofences egf on egf.id = d.end_geofence_id
       left join journal.drive_tags t on t.drive_id = d.id
      where d.car_id = $1 and d.end_date is not null and d.distance >= 0.2 and d.start_date > now() - interval '400 days'
      order by d.start_date desc`,
    [carId, TZ],
  );
}

const features = (r: Row): DriveFeatures => ({
  id: r.id, tag: r.tag, source: r.source, startCell: cell(r.sg, r.sx), endCell: cell(r.eg, r.ex), weekend: r.weekend, minutes: r.minutes,
});

/** Untagged drives from the last 60 days with a clear suggestion from the owner's own hand-made tags, newest first. */
export async function getTagSuggestions(limit = 5): Promise<SuggestedDrive[]> {
  const [rows, settings] = await Promise.all([loadRows(), getSettings()]);
  const place = placeFinder(settings);
  const all = rows.map(features);
  const recent = Date.now() - 60 * 86_400_000;
  const out: SuggestedDrive[] = [];
  for (const [i, r] of rows.entries()) {
    if (out.length >= limit) break;
    if (r.tag || r.start.getTime() < recent) continue;
    const s = suggestFor(all[i], all);
    if (!s) continue;
    out.push({
      ...s, km: r.km,
      when: r.start.toLocaleString("en-CA", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ }),
      from: place(r.slat, r.slon) ?? r.splace ?? "Unknown place", to: place(r.elat, r.elon) ?? r.eplace ?? "Unknown place",
    });
  }
  return out;
}

/** The current suggestion for one drive, worked out again on the server, so a tag can only be accepted if it is still the suggestion. */
export async function suggestionForDrive(driveId: number): Promise<Suggestion | null> {
  const rows = await loadRows();
  const all = rows.map(features);
  const target = all.find((d) => d.id === driveId);
  return target ? suggestFor(target, all) : null;
}
