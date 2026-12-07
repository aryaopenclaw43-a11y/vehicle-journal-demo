import "server-only";

import { getAlerts } from "./alerts";
import { billPdf } from "./bill-pdf";
import { read, write } from "./db";
import { getSettings, sNum, sStr, TZ, today } from "./journal-data";
import { carId, snapshot } from "./live";
import { getHomeMoney } from "./money";
import { countUntagged } from "./sessions";
import { sendDocument, sendMessage, telegramConfigured } from "./telegram";
import { weatherNow } from "./weather";

const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-CA", { maximumFractionDigits: Math.abs(n) < 100 ? 2 : 0, minimumFractionDigits: Math.abs(n) < 100 ? 2 : 0 })}`;
const localNow = () => {
  const d = new Date();
  return {
    day: today(),
    time: d.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }),
    weekday: d.toLocaleDateString("en-US", { timeZone: TZ, weekday: "short" }),
    dom: Number(today().slice(8)),
  };
};

/** The evening message. Also shown as a preview in Settings. */
export async function buildSummary() {
  const s = await getSettings();
  const uberStart = sStr(s, "uber_start_date", "2030-01-01");
  const [m, w, untagged, [d], alerts] = await Promise.all([
    getHomeMoney(),
    weatherNow(),
    countUntagged(uberStart),
    read<{ km: number; n: number; uber: number }>(
      `select coalesce(sum(d.distance), 0)::float as km, count(*)::int as n,
              coalesce(sum(d.distance) filter (where t.tag = 'uber'), 0)::float as uber
         from drives d left join journal.drive_tags t on t.drive_id = d.id
        where d.car_id = $1 and d.distance >= 0.2 and (d.start_date at time zone 'utc' at time zone $2)::date = $3::date`,
      [carId, TZ, today()],
    ),
    getAlerts(),
  ]);
  const live = snapshot().values;
  const pct = live.battery_level?.value;
  const range = live.rated_battery_range_km?.value;
  const plugged = live.plugged_in?.value === "true";
  const date = new Date().toLocaleDateString("en-CA", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });

  const lines = [
    `Model 3, ${date}`,
    `Battery ${pct ?? "?"}%${range ? `, ${Math.round(Number(range))} km` : ""}. ${plugged ? "Plugged in." : "Not plugged in."}${
      w.lowNext18h != null && w.lowNext18h < 0 && !plugged ? ` Low of ${Math.round(w.lowNext18h)} °C tonight, plug in.` : ""
    }`,
    `Today: ${Math.round(d?.km ?? 0)} km in ${d?.n ?? 0} ${d?.n === 1 ? "drive" : "drives"}${d?.uber ? `, ${Math.round(d.uber)} km Uber` : ""}.`,
    `${m.month.label}: landlord bill ${money(m.month.landlordBill)}, gas saved ${money(m.month.gasSaved)}.`,
    `Goal: ${money(m.goal.paidOff)} of ${money(m.goal.total)} paid off. Jar ${money(m.jar.balance)}.`,
  ];
  if (untagged > 0) lines.push(`${untagged} ${untagged === 1 ? "session needs" : "sessions need"} a tag.`);
  const warn = alerts.filter((a) => a.level === "warn");
  if (warn.length) lines.push("", ...warn.map((a) => `! ${a.title}`));
  return lines.join("\n");
}

async function wasSent(key: string, withinHours?: number) {
  const [r] = await read<{ sent_at: Date }>("select sent_at from journal.notifications_sent where key = $1", [key]);
  if (!r) return false;
  return withinHours == null ? true : Date.now() - r.sent_at.getTime() < withinHours * 3_600_000;
}
async function markSent(key: string, detail?: string) {
  await write(
    `insert into journal.notifications_sent (key, detail) values ($1, $2)
     on conflict (key) do update set sent_at = now(), detail = excluded.detail`,
    [key, detail ?? null],
  );
}

let warnedUnconfigured = false;

/** Runs every few minutes from the worker. Sends whatever is due, once. */
export async function notifyTick() {
  if (!telegramConfigured()) {
    if (!warnedUnconfigured) console.log("[telegram] not set up yet, skipping (add the token and chat id to .env)");
    warnedUnconfigured = true;
    return;
  }
  const s = await getSettings();
  const now = localNow();
  const summaryAt = sStr(s, "telegram_summary_time", "21:00");
  const billAt = sStr(s, "telegram_bill_time", "09:00");
  const repeat = sNum(s, "telegram_alert_repeat_hours", 12) ?? 12;

  // 1. Alerts that need action, repeated while still active.
  for (const a of (await getAlerts()).filter((x) => x.level === "warn")) {
    const key = `alert:${a.id}`;
    if (await wasSent(key, repeat)) continue;
    await sendMessage(`${a.title}\n${a.detail}`);
    await markSent(key, a.title);
  }

  // 2. Evening summary.
  if (now.time >= summaryAt && !(await wasSent(`summary:${now.day}`))) {
    await sendMessage(await buildSummary());
    await markSent(`summary:${now.day}`);
  }

  // 3. Weekly untagged reminder.
  const week = `${now.day.slice(0, 4)}-${Math.ceil((Date.parse(now.day) - Date.parse(`${now.day.slice(0, 4)}-01-01`)) / 604_800_000)}`;
  if (now.weekday === sStr(s, "telegram_untagged_day", "Sun") && now.time >= summaryAt && !(await wasSent(`untagged:${week}`))) {
    const n = await countUntagged(sStr(s, "uber_start_date", "2030-01-01"));
    if (n > 0) await sendMessage(`${n} ${n === 1 ? "session needs" : "sessions need"} a tag this week. Open the dashboard, Uber and family.`);
    await markSent(`untagged:${week}`, String(n));
  }

  // 4. Last month's landlord bill on the 1st (or the next two days, if the PC was off on the 1st).
  if ((now.dom === 1 && now.time >= billAt) || now.dom === 2 || now.dom === 3) {
    const [y, mo] = now.day.split("-").map(Number);
    const prev = mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`;
    if (!(await wasSent(`bill:${prev}`))) {
      const pdf = await billPdf(prev);
      await sendDocument(pdf.bytes, pdf.filename, `Landlord bill: ${money(pdf.total)} for ${pdf.kwh.toFixed(1)} kWh.`);
      await markSent(`bill:${prev}`, money(pdf.total));
    }
  }
}
