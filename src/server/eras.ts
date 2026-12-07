import "server-only";

import { cache } from "react";
import type { Era } from "@/lib/eras";
import { read } from "./db";
import { TZ, today } from "./journal-data";
import { carId } from "./live";

export const firstPositionDay = cache(async () => {
  const [row] = await read<{ day: string | null }>(
    "select (min(date) at time zone 'UTC' at time zone $2)::date::text as day from positions where car_id = $1", [carId, TZ],
  );
  return row?.day ?? null;
});

export const getEraTimeline = cache(async () => {
  const [found, edited, marks] = await Promise.all([
    read<Era>(`
      select 'first-position' as id, (min(date) at time zone 'UTC' at time zone $2)::date::text as day,
             'First TeslaMate recording' as name, 0 as color, 'TeslaMate' as source
        from positions where car_id = $1 having min(date) is not null
      union all
      select 'first-shift', (min(started_at) at time zone $2)::date::text, 'First recorded Uber shift', 1, 'Shift log'
        from journal.shifts where ended_at is not null having min(started_at) is not null
      union all
      select 'tire-' || e.id, e.on_date::text, 'Winter tires fitted', 2, 'Tire log'
        from journal.tire_events e join journal.tire_sets s on e.set_id = s.id
        where e.kind = 'on' and s.season = 'winter' and e.deleted_at is null and s.deleted_at is null`, [carId, TZ]),
    read<Omit<Era, "source"> & { deleted_at: Date | null }>("select id,day::text,name,color,deleted_at from journal.eras"),
    read<{ day: string }>("select distinct day::text from journal.bookmarks where deleted_at is null order by day::text"),
  ]);
  const eras = new Map(found.map((era) => [era.id, era]));
  for (const { deleted_at, ...era } of edited) {
    if (deleted_at) eras.delete(era.id);
    else eras.set(era.id, { ...era, source: "Owner" });
  }
  const all = [...eras.values()].filter((era) => era.day <= today()).sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id));
  return { eras: all, start: found.find((era) => era.id === "first-position")?.day ?? all[0]?.day ?? today(), marks: marks.map((row) => row.day) };
});
