import "server-only";

import { bookChecks } from "./audit-books";
import { read } from "./db";
import { carId } from "./live";

/**
 * The audit (work order 8, item 23, first version): checks the books balance. It only reads, and it never corrects anything.
 * Every row says what was compared and what it found; a mismatch becomes an amber row with the numbers, not a silent fix.
 * Compared today: drives against the odometer, each drive against its own odometer readings, charging energy plausibility,
 * and duplicate records. The Ledger month totals against the Money page, figure history against today's values and unreviewed duplicate Ledger entries
 * are compared in `audit-books.ts`. It runs as a Night Shift step and reports one line there.
 */
export type AuditStatus = "ok" | "check" | "info";
export type AuditRow = { id: string; label: string; status: AuditStatus; detail: string; href?: string };
export type AuditResult = { at: string; rows: AuditRow[]; notChecked: string[]; windowDays: number };

const DAYS = 30;
const km = (n: number) => `${n.toFixed(1)} km`;

export async function runAudit(): Promise<AuditResult> {
  const rows: AuditRow[] = [];

  // 1. Drives' total km against the odometer change over the same days.
  const [tot] = await read<{ drives: string; sum: string | null; first_odo: string | null; last_odo: string | null }>(
    `select count(*)::text as drives, sum(distance)::text as sum, min(start_km)::text as first_odo, max(coalesce(end_km, start_km))::text as last_odo
       from drives where car_id = $1 and start_date > now() - ($2 || ' days')::interval and end_date is not null`,
    [carId, String(DAYS)],
  );
  const driven = Number(tot?.sum ?? 0);
  const odo = Number(tot?.last_odo ?? 0) - Number(tot?.first_odo ?? 0);
  if (Number(tot?.drives ?? 0) === 0) {
    rows.push({ id: "odometer", label: `Drives against the odometer, last ${DAYS} days`, status: "info", detail: "No completed drives in this window, so there is nothing to compare." });
  } else {
    const diff = Math.abs(driven - odo);
    const tol = Math.max(2, odo * 0.03);
    rows.push({
      id: "odometer",
      label: `Drives against the odometer, last ${DAYS} days`,
      status: diff <= tol ? "ok" : "check",
      detail: `${tot?.drives} drives add up to ${km(driven)}; the odometer moved ${km(odo)} between the first drive's start and the last drive's end. Difference ${km(diff)} (allowed ${km(tol)}).`,
      href: "/drives",
    });
  }

  // 2. Each drive against its own odometer readings.
  const [per] = await read<{ n: string; off: string; open: string }>(
    `select count(*)::text as n,
            count(*) filter (where end_km is not null and abs((end_km - start_km) - distance) > 1)::text as off,
            count(*) filter (where end_date is null or end_km is null)::text as open
       from drives where car_id = $1 and start_date > now() - ($2 || ' days')::interval`,
    [carId, String(DAYS)],
  );
  const off = Number(per?.off ?? 0);
  rows.push({
    id: "drive-odometer",
    label: "Every drive against its own odometer readings",
    status: off === 0 ? "ok" : "check",
    detail: off === 0 ? `${per?.n} drives checked: none disagrees with its own start and end odometer by more than 1 km.` : `${off} of ${per?.n} drives disagree with their own odometer readings by more than 1 km.`,
    href: "/drives",
  });
  const open = Number(per?.open ?? 0);
  rows.push({
    id: "open-drives",
    label: "Drives that never finished",
    status: open === 0 ? "ok" : "info",
    detail: open === 0 ? "No drive is left open." : `${open} drive${open === 1 ? " has" : "s have"} no end recorded. That is normal while a drive is in progress; if the car is parked, TeslaMate closed it badly.`,
    href: "/drives",
  });

  // 3. Charging energy plausibility. Missing, negative or above 120 kWh is impossible for one session in this car.
  const [ch] = await read<{ n: string; bad: string; implaus: string }>(
    `select count(*)::text as n,
            count(*) filter (where charge_energy_added is null or charge_energy_added < 0 or charge_energy_added > 120)::text as bad,
            count(*) filter (where charge_energy_added > 0 and end_battery_level - start_battery_level >= 10
                              and (charge_energy_added / ((end_battery_level - start_battery_level) / 100.0)) not between 35 and 90)::text as implaus
       from charging_processes where car_id = $1`,
    [carId],
  );
  const bad = Number(ch?.bad ?? 0);
  rows.push({
    id: "charge-energy",
    label: "Charging sessions: energy is possible",
    status: bad === 0 ? "ok" : "check",
    detail: bad === 0 ? `${ch?.n} sessions checked: every one reports between 0 and 120 kWh.` : `${bad} of ${ch?.n} sessions report no energy, a negative amount, or more than 120 kWh. Open the charging history to look at them.`,
    href: "/charging",
  });
  const implaus = Number(ch?.implaus ?? 0);
  rows.push({
    id: "charge-vs-battery",
    label: "Charging energy against the battery change",
    status: implaus === 0 ? "ok" : "check",
    detail: implaus === 0 ? "For sessions that added 10% or more, the energy per 100% of battery sits between 35 and 90 kWh, as expected for this pack." : `${implaus} session${implaus === 1 ? "" : "s"} that added 10% or more imply a pack of less than 35 or more than 90 kWh.`,
    href: "/charging",
  });

  // 4. Duplicate records. Two drives that start in the same minute and are both real (0.5 km or more) are suspicious. A 0.0 to 0.1 km
  // fragment starting beside a real drive is a TeslaMate artefact, reported for information only.
  const [dup] = await read<{ real: string; frag: string; c: string }>(
    `select (select count(*) from (select 1 from drives where car_id = $1 and distance >= 0.5 group by date_trunc('minute', start_date) having count(*) > 1) x)::text as real,
            (select count(*) from (select 1 from drives where car_id = $1 group by date_trunc('minute', start_date) having count(*) > 1 and min(distance) < 0.5 and max(distance) >= 0) y)::text as frag,
            (select count(*) from (select 1 from charging_processes where car_id = $1 group by date_trunc('minute', start_date) having count(*) > 1) z)::text as c`,
    [carId],
  );
  const dupReal = Number(dup?.real ?? 0);
  const dupCharge = Number(dup?.c ?? 0);
  rows.push({
    id: "duplicates",
    label: "No duplicate drives or charging sessions",
    status: dupReal + dupCharge === 0 ? "ok" : "check",
    detail: dupReal + dupCharge === 0 ? "No two real drives, and no two charging sessions, start in the same minute." : `${dupReal} minute${dupReal === 1 ? "" : "s"} where two real drives start together and ${dupCharge} where two charging sessions do.`,
    href: dupReal + dupCharge === 0 ? undefined : "/drives",
  });
  const frag = Number(dup?.frag ?? 0);
  if (frag > 0) {
    rows.push({
      id: "fragments",
      label: "Tiny drive fragments beside real drives",
      status: "info",
      detail: `${frag} drive${frag === 1 ? " is" : "s are"} under 0.5 km and start in the same minute as another drive. TeslaMate sometimes splits off a fragment at the start of a trip. They are not duplicates and add almost no distance.`,
    });
  }

  rows.push(...(await bookChecks()));

  return {
    at: new Date().toISOString(),
    rows,
    windowDays: DAYS,
    notChecked: [],
  };
}
