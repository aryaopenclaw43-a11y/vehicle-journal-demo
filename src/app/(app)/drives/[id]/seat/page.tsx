import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { PageHeader } from "@/components/page-header";
import { getDriveDetail } from "@/server/drive-data";
import { getSettings, TZ } from "@/server/journal-data";
import { pickTiles } from "@/server/map-tiles";
import { control } from "../../routes/parts";
import { DriverSeat } from "./seat";

export const dynamic = "force-dynamic";

export default async function DriverSeatPage({ params }: { params: Promise<{ id: string }> }) {
  const [route, jar] = await Promise.all([params, cookies()]);
  const id = Number(route.id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const demo = jar.get("demo")?.value === "1";
  const [detail, settings] = await Promise.all([demo ? null : getDriveDetail(id), getSettings()]);
  if (!demo && !detail) notFound();
  const format = new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: TZ });
  return <div className="grid gap-4">
    <PageHeader title="Driver’s Seat" sub="Ride a saved drive from behind the wheel. The speed, power and battery are the saved samples; the scenery outside is the local map, drawn as an illustration." actions={<Link className={control} href={`/drives/${id}`}>Back to drive</Link>} />
    {detail ? <DriverSeat key={id} id={id} series={detail.series} start={detail.seriesStartedAt} labels={detail.series.t.map((t) => format.format(detail.seriesStartedAt + t * 1000))} tiles={pickTiles(settings)} theme={jar.get("theme")?.value === "light" ? "light" : "dark"} /> : <p>Recorded drives are hidden in Demo.</p>}
  </div>;
}
