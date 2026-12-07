import "server-only";

import { read } from "./db";
import { getSettings, sBool, sNum, today } from "./journal-data";
import { carId, snapshot } from "./live";

export { backupStatus, copyStatus, packStatus } from "./backup-status";

export type Alert = { id: string; level: "warn" | "info"; title: string; detail: string; href?: string };

const BAR_TO_PSI = 14.5038;
const TIRES: Record<string, string> = { fl: "Front left", fr: "Front right", rl: "Rear left", rr: "Rear right" };

function hoursSince(d: Date | null | undefined) {
  return d ? (Date.now() - d.getTime()) / 3_600_000 : null;
}
function fmtHours(h: number) {
  return h < 48 ? `${Math.round(h)} hours` : `${Math.round(h / 24)} days`;
}

export async function getAlerts(): Promise<Alert[]> {
  const alerts: Alert[] = [];
  const live = snapshot();
  const v = (k: string) => live.values[k]?.value;

  const [settings, [seen], [full]] = await Promise.all([
    getSettings(),
    read<{ last: Date | null }>(
      `select greatest(
         (select max(date) from positions where car_id = $1),
         (select max(start_date) from states where car_id = $1),
         (select max(end_date) from charging_processes where car_id = $1)) as last`,
      [carId],
    ),
    read<{ end_date: Date; end_battery_level: number; drove_since: boolean }>(
      `select cp.end_date, cp.end_battery_level,
              exists (select 1 from drives d where d.car_id = $1 and d.start_date > cp.end_date) as drove_since
         from charging_processes cp where cp.car_id = $1 and cp.end_date is not null
        order by cp.end_date desc limit 1`,
      [carId],
    ),
  ]);

  const quiet = hoursSince(seen?.last);
  if (quiet != null && quiet > 24) {
    alerts.push({ id: "stale", level: "info", title: "Fictional data", detail: `The most recent stored demo sample is ${fmtHours(quiet)} old.` });
  }

  // 4. Low tire pressure
  const low = sNum(settings, "tpms_low_bar", 2.6) ?? 2.6;
  const lowTires = Object.entries(TIRES)
    .map(([k, name]) => ({ name, bar: Number(v(`tpms_pressure_${k}`)), warn: v(`tpms_soft_warning_${k}`) === "true" }))
    .filter((t) => Number.isFinite(t.bar) && t.bar > 0 && (t.bar < low || t.warn));
  if (sBool(settings, "alert_tires", true) && lowTires.length) {
    alerts.push({
      id: "tires",
      level: "warn",
      title: lowTires.length === 1 ? `${lowTires[0].name} tire is low` : `${lowTires.length} tires are low`,
      detail: `${lowTires.map((t) => `${t.name} ${Math.round(t.bar * BAR_TO_PSI)} psi`).join(", ")}. Recommended is 42 psi when cold. Cold weather lowers pressure.`,
    });
  }

  // 5. Sitting at 100% for more than 48 hours
  const battery = Number(v("battery_level"));
  const sinceFull = hoursSince(full?.end_date);
  if (full && full.end_battery_level >= 99 && !full.drove_since && sinceFull != null && sinceFull > 48 && battery >= 98) {
    alerts.push({
      id: "full",
      level: "info",
      title: `Sitting at 100% for ${fmtHours(sinceFull)}`,
      detail: "Fine for an LFP battery now and then, but best to drive soon after a full charge.",
    });
  }

  // 6. Sessions since Uber started that still need a tag
  try {
    const { countUntagged } = await import("./sessions");
    const n = sBool(settings, "alert_untagged", true) ? await countUntagged(typeof settings.uber_start_date === "string" ? settings.uber_start_date : "2030-01-01") : 0;
    if (n > 0) {
      alerts.push({
        id: "untagged",
        level: "info",
        title: `${n} ${n === 1 ? "session needs" : "sessions need"} a tag`,
        detail: "Tag them as Uber, Family or Personal so the logbook and earnings per km stay right.",
        href: "/trips?show=untagged",
      });
    }
  } catch (e) {
    console.error("[alerts] untagged:", (e as Error).message);
  }

  // 7. Renewals due within 30 days (item 56)
  try {
    const { renewalsDue } = await import("./money-extra");
    for (const r of await renewalsDue(30)) {
      alerts.push({
        id: `renewal-${r.label}-${r.due_on}`,
        level: "info",
        title: r.left < 0 ? `${r.label} was due ${-r.left} ${-r.left === 1 ? "day" : "days"} ago` : r.left === 0 ? `${r.label} is due today` : `${r.label} is due in ${r.left} ${r.left === 1 ? "day" : "days"}`,
        detail: `Due on ${r.due_on}. Edit renewals on the Money entries page.`,
        href: "/money/entries",
      });
    }
  } catch (e) {
    console.error("[alerts] renewals:", (e as Error).message);
  }

  // 8. Tire season: the 7-day average temperature crossed 7 degrees C within the last 3 weeks (item 82)
  try {
    const { getTireSeason } = await import("./health-extra");
    const { cross } = await getTireSeason();
    if (cross && (Date.parse(today()) - Date.parse(cross.day)) / 86_400_000 <= 21) {
      alerts.push({
        id: `tires-${cross.to}-${cross.day.slice(0, 4)}`,
        level: "info",
        title: cross.to === "winter" ? "Time to think about winter tires" : "Time to think about summer tires",
        detail: `The 7-day average temperature in Demo region went ${cross.to === "winter" ? "below" : "above"} 7 °C on ${cross.day}. Log the swap in the service list on the Car page when it is done.`,
        href: "/car",
      });
    }
  } catch (e) {
    console.error("[alerts] tires:", (e as Error).message);
  }

  // 8b. Glovebox documents running out within 30 days
  try {
    const { documentsDue } = await import("./ownership");
    for (const d of await documentsDue()) {
      alerts.push({
        id: `doc-${d.id}-${d.left != null && d.left <= 7 ? "7" : "30"}`,
        level: "info",
        title: d.left != null && d.left < 0 ? `${d.title} ran out ${-d.left} ${-d.left === 1 ? "day" : "days"} ago` : d.left === 0 ? `${d.title} runs out today` : `${d.title} runs out in ${d.left} ${d.left === 1 ? "day" : "days"}`,
        detail: `Renewal date ${d.expires_on}. Update it in the Glovebox when it is renewed.`,
        href: "/car/glovebox",
      });
    }
  } catch (e) {
    console.error("[alerts] documents:", (e as Error).message);
  }

  // 8d. Care: a wash reminder from November to April after 21 days of driving on salted roads
  try {
    const { washReminder } = await import("./care");
    const w = await washReminder();
    if (w) {
      alerts.push({
        id: `wash-${w.last ?? "never"}`,
        level: "info",
        title: "Time for a wash",
        detail: `${w.drivingDays} days of driving since ${w.last ? `the last wash on ${w.last}` : "the car was bought (no wash is logged)"}. Road salt is hard on the underbody; a wash with an underbody rinse helps. Log it in the Care log when done.`,
        href: "/car/care",
      });
    }
  } catch (e) {
    console.error("[alerts] wash:", (e as Error).message);
  }

  // 9. Guardian: quiet drift notices, each shown here once, then kept on /car/guardian.
  try {
    const { guardianAlerts } = await import("./guardian");
    alerts.push(...(await guardianAlerts()));
  } catch (e) {
    console.error("[alerts] guardian:", (e as Error).message);
  }

  // 10. Expected entries still missing after the owner's grace days (Settings > Expected entries).
  try {
    const { expectedForAlerts } = await import("./expected-entries");
    const missing = await expectedForAlerts();
    if (missing.length) {
      alerts.push({
        id: "expected", level: "info", href: "/money/entries#missing",
        title: `${missing.length} expected ${missing.length === 1 ? "entry is" : "entries are"} missing`,
        detail: `${missing.slice(0, 2).map((m) => m.label).join("; ")}${missing.length > 2 ? ` and ${missing.length - 2} more` : ""}. Open the Ledger to add them.`,
      });
    }
  } catch (e) {
    console.error("[alerts] expected entries:", (e as Error).message);
  }

  // 11. A spot the car keeps arriving at with no name (Name this place).
  try {
    const { placePromptsForAlerts } = await import("./place-prompts");
    const spots = await placePromptsForAlerts();
    if (spots.length) {
      alerts.push({ id: "name-place", level: "info", href: "/drives/places#name-places", title: `You've stopped at an unnamed place ${spots[0].stops} times`, detail: "Name it so it shows by name everywhere." });
    }
  } catch (e) {
    console.error("[alerts] name this place:", (e as Error).message);
  }

  return alerts;
}
