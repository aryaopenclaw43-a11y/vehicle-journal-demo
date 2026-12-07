import { cookies } from "next/headers";
import { read } from "@/server/db";
import { getGuardian } from "@/server/guardian";
import { carId } from "@/server/live";
import { currentFigures, figures } from "@/server/figures/registry";

const tracked = figures.filter((figure) => ["car.odometer", "money.jar", "money.loanBalance", "money.earnedBack", "battery.health"].includes(figure.id));
const options = { headers: { "Cache-Control": "private, no-store" } };

export async function GET(request: Request) {
  if ((await cookies()).get("demo")?.value === "1") return Response.json(null, options);
  const since = Number(new URL(request.url).searchParams.get("since"));
  const away = Date.now() - since;
  if (!Number.isSafeInteger(since) || away < 6 * 3600_000 || away > 370 * 86_400_000) {
    return Response.json(null, { ...options, status: 400 });
  }
  const timestamp = new Date(since).toISOString();
  try {
    const [counts, before, after, guardian] = await Promise.all([
      read<{ drives: number; charges: number; entries: number }>(
        `select
          (select count(*)::int from drives where car_id = $1 and end_date >= $2::timestamptz at time zone 'UTC') as drives,
          (select count(*)::int from charging_processes where car_id = $1 and end_date >= $2::timestamptz at time zone 'UTC') as charges,
          (select count(*)::int from journal.activity_log where at >= $2::timestamptz and tbl in ('uber_earnings','expenses','charge_costs')
            and op = 'INSERT' and undone_at is null) as entries`, [carId, timestamp],
      ),
      read<{ figure_id: string; value: number }>(
        `select distinct on (figure_id) figure_id, value
         from journal.figure_history where figure_id = any($1::text[]) and source = 'snapshot' and captured_at <= $2
         order by figure_id, captured_at desc`, [tracked.map((f) => f.id), timestamp],
      ),
      currentFigures(tracked),
      getGuardian().catch(() => null),
    ]);
    const old = new Map(before.map((r) => [r.figure_id, r.value]));
    const changes = after.flatMap(({ id, value }) => {
      const prev = old.get(id);
      const figure = tracked.find((f) => f.id === id);
      if (!figure || typeof prev !== "number" || typeof value !== "number" || Math.abs(value - prev) < 0.01) return [];
      return [{ label: figure.label, unit: figure.unit, value: value - prev }];
    });
    const guardianCount = guardian?.active.filter((r) => !r.dismissed && guardian.enabled[r.notice.kind] && Date.parse(r.first) >= since).length ?? null;
    return Response.json({ ...counts[0], changes, guardian: guardianCount, comparable: before.length > 0 }, options);
  } catch (error) {
    console.error("[figure digest]", error);
    return Response.json(null, { ...options, status: 503 });
  }
}
