"use server";

import { revalidatePath } from "next/cache";

import { FIELDS, PRICE_KINDS, parseField } from "@/lib/settings-schema";
import { write } from "@/server/db";

export type FormState = { ok: boolean; message: string } | null;

// Settings that change how drives are grouped or auto-tagged.
const SESSION_KEYS = new Set([
  "school_auto_tag",
  "session_gap_minutes",
  "school_morning",
  "school_afternoon",
  "school_lat",
  "school_lon",
  "school_name",
  "home_lat",
  "home_lon",
  "place_radius_m",
]);

/** Every number is connected, so any change re-runs every page's calculations. */
async function refresh(keys: string[] = []) {
  if (keys.some((k) => SESSION_KEYS.has(k))) {
    const { rebuildSessions } = await import("@/server/sessions");
    await rebuildSessions().catch((e) => console.error("[settings] sessions rebuild:", (e as Error).message));
  }
  revalidatePath("/", "layout");
}

async function upsert(key: string, value: unknown) {
  await write(
    `insert into journal.settings (key, value) values ($1, $2::jsonb)
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, JSON.stringify(value)],
  );
}

/** Saves one group of settings from the Settings page. Only keys in the schema are accepted. */
export async function saveSettings(_: FormState, form: FormData): Promise<FormState> {
  const updates: [string, unknown][] = [];
  for (const [key, raw] of form.entries()) {
    const f = FIELDS.get(key);
    if (!f) continue;
    const r = parseField(f, String(raw));
    if (!r.ok) return { ok: false, message: r.message };
    updates.push([key, r.value]);
  }
  if (!updates.length) return { ok: false, message: "Nothing to save." };
  try {
    for (const [key, value] of updates) await upsert(key, value);
    await refresh(updates.map(([k]) => k));
    return { ok: true, message: "Saved. Everything is recalculated." };
  } catch (e) {
    console.error("[settings]", e);
    return { ok: false, message: "Couldn't save. Check that the database is running." };
  }
}

/** One value from an inline edit button anywhere in the dashboard. */
export async function saveOneSetting(_: FormState, form: FormData): Promise<FormState> {
  const key = String(form.get("key") ?? "");
  const f = FIELDS.get(key);
  if (!f) return { ok: false, message: "This value can't be edited here." };
  const r = parseField(f, String(form.get("value") ?? ""));
  if (!r.ok) return { ok: false, message: r.message };
  try {
    await upsert(key, r.value);
    await refresh([key]);
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[setting]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

/**
 * Inline edit of a price: corrects the price that applies today, for the whole period it covers.
 * To record a change from a later date instead, use "Add price" in Settings.
 */
export async function savePriceNow(_: FormState, form: FormData): Promise<FormState> {
  const kind = String(form.get("kind") ?? "");
  const meta = PRICE_KINDS.find((p) => p.kind === kind);
  if (!meta) return { ok: false, message: "Unknown price." };
  const price = Number(String(form.get("value") ?? "").replace(/[$,\s]/g, ""));
  if (!Number.isFinite(price) || price < 0 || price > meta.max) return { ok: false, message: `Enter a price between 0 and ${meta.max}.` };
  try {
    const rows = await write<{ id: number }>(
      `update journal.price_history set price = $2, note = 'Edited on the dashboard'
        where id = (select id from journal.price_history where kind = $1 and effective_from <= current_date
                     order by effective_from desc limit 1)
       returning id`,
      [kind, price],
    );
    if (!rows.length) {
      await write("insert into journal.price_history (kind, price, effective_from, note) values ($1, $2, current_date, 'Edited on the dashboard')", [
        kind,
        price,
      ]);
    }
    await refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[price now]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

/** Sets home or school to where the car is parked right now (from the live feed). */
export async function setPlaceFromCar(_: FormState, form: FormData): Promise<FormState> {
  const which = form.get("which") === "school" ? "school" : form.get("which") === "home" ? "home" : null;
  if (!which) return { ok: false, message: "Unknown place." };
  const { snapshot } = await import("@/server/live");
  const v = snapshot().values;
  const lat = Number(v.latitude?.value);
  const lon = Number(v.longitude?.value);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) {
    return { ok: false, message: "The car's location isn't known right now. Wake the car and try again." };
  }
  try {
    await upsert(`${which}_lat`, Math.round(lat * 1e6) / 1e6);
    await upsert(`${which}_lon`, Math.round(lon * 1e6) / 1e6);
    // Sessions and auto tags use these places.
    const { rebuildSessions } = await import("@/server/sessions");
    await rebuildSessions().catch(() => { /* The saved edit survives a failure in the follow-up refresh. */ });
    await refresh();
    return { ok: true, message: `${which === "home" ? "Home" : "School"} set to where the car is now.` };
  } catch (e) {
    console.error("[place]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

export async function sendTelegramTest(_: FormState): Promise<FormState> {
  const { telegramConfigured, sendMessage } = await import("@/server/telegram");
  if (!telegramConfigured()) {
    return { ok: false, message: "External messaging is disabled in the standalone demo." };
  }
  try {
    const { buildSummary } = await import("@/server/notify");
    await sendMessage(`Test from your Model 3 journal.\n\n${await buildSummary()}`);
    return { ok: true, message: "Sent. Check Telegram." };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/** A new price from a date on. Earlier periods keep their old price. */
export async function savePrice(_: FormState, form: FormData): Promise<FormState> {
  const kind = String(form.get("kind"));
  const meta = PRICE_KINDS.find((p) => p.kind === kind);
  if (!meta) return { ok: false, message: "Unknown price." };
  const price = Number(String(form.get("price") ?? "").replace(/[$,\s]/g, ""));
  const from = String(form.get("from") ?? "");
  if (!Number.isFinite(price) || price < 0 || price > meta.max) return { ok: false, message: `Enter a price between 0 and ${meta.max}.` };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return { ok: false, message: "Pick the date the price starts." };
  try {
    await write(
      `insert into journal.price_history (kind, price, effective_from, note) values ($1, $2, $3, 'Set in Settings')
       on conflict (kind, effective_from) do update set price = excluded.price, note = excluded.note`,
      [kind, price, from],
    );
    await refresh();
    return { ok: true, message: "Price saved." };
  } catch (e) {
    console.error("[settings price]", e);
    return { ok: false, message: "Couldn't save. Check that the database is running." };
  }
}

export async function deletePrice(_: FormState, form: FormData): Promise<FormState> {
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) return { ok: false, message: "Unknown price." };
  try {
    // Keep at least one price per kind so calculations always have a number.
    const rows = await write<{ n: number }>(
      `delete from journal.price_history p where p.id = $1
         and (select count(*) from journal.price_history q where q.kind = p.kind) > 1
       returning 1 as n`,
      [id],
    );
    if (!rows.length) return { ok: false, message: "Each price needs at least one entry." };
    await refresh();
    return { ok: true, message: "Removed." };
  } catch (e) {
    console.error("[settings price delete]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}
