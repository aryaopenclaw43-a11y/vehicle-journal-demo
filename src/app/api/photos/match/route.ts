import { revalidatePath } from "next/cache";

import { matchPhotoLocation, readPhotoLocation } from "@/lib/photo-match";
import { read } from "@/server/db";
import { localDay } from "@/server/drive-data";
import { carId } from "@/server/live";
import { MAX_BYTES, savePhoto } from "@/server/uploads";

const error = (message: string, status = 400) => Response.json({ ok: false, message }, { status });

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length"));
  if (length > MAX_BYTES + 64 * 1024) return error("Choose a JPEG of 5 MB or less.", 413);
  try {
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) return error("Choose a JPEG first.");
    if (file.type !== "image/jpeg" || !file.size || file.size > MAX_BYTES) {
      return error("Choose a JPEG of 5 MB or less. For iPhone HEIC photos, make a JPEG copy or use Most Compatible for future photos.");
    }
    const location = readPhotoLocation(new Uint8Array(await file.arrayBuffer()));
    if (!location) return error("The JPEG needs a capture time and GPS location for automatic matching.");
    const samples = await read<{ driveId: number; at: Date; lat: number; lon: number }>(`
      select d.id as "driveId", p.date as at, p.latitude::float as lat, p.longitude::float as lon
      from positions p join drives d on d.id = p.drive_id and d.car_id = p.car_id
      where p.car_id = $1 and d.end_date is not null
        and p.date between $2::timestamp - interval '10 minutes' and $2::timestamp + interval '10 minutes'
        and p.latitude is not null and p.longitude is not null`,
    [carId, new Date(location.time).toISOString().slice(0, -1)]);
    const driveId = matchPhotoLocation(location, samples.map(({ at, ...sample }) => ({ ...sample, time: at.getTime() })));
    if (driveId == null) return error("No single drive matched both the photo time and location. You can add the photo manually on a drive page.", 422);
    const result = await savePhoto("drive", driveId, file, new Date(location.time));
    if (!result.ok) return error(result.message);
    revalidatePath(`/drives/${driveId}`);
    revalidatePath("/recap");
    return Response.json({ ok: true, driveId, day: localDay(new Date(location.time)) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return error("The photo could not be matched and saved.", 500);
  }
}
