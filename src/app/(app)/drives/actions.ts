"use server";

import { revalidatePath } from "next/cache";

import { MAX_BULK } from "@/lib/bulk-select";
import { read, write } from "@/server/db";
import { TZ } from "@/server/journal-data";
import { applyTagRules, previewRule } from "@/server/tag-rules";
import { deletePhoto, type Kind } from "@/server/uploads";

export type Result = { ok: boolean; message: string };
export type FormState = Result | null;
const refresh = () => revalidatePath("/", "layout");

/** It learns your tags (item 29): accepts the suggested tag for one drive. The suggestion is worked out again here, so only the current one can be accepted. */
export async function acceptTagSuggestion(driveId: number, tag: string): Promise<Result> {
  if (!Number.isInteger(driveId) || driveId < 1) return { ok: false, message: "Unknown drive." };
  if (tag !== "uber" && tag !== "family" && tag !== "personal") return { ok: false, message: "Unknown tag." };
  const { suggestionForDrive } = await import("@/server/tag-suggestions");
  const current = await suggestionForDrive(driveId).catch(() => null);
  if (!current || current.tag !== tag) return { ok: false, message: "That suggestion is no longer there." };
  return tagDrives([driveId], tag);
}

/** Select many (item 28): one bookmark note at the start of each selected drive, up to twenty drives. */
export async function bookmarkDrives(ids: number[], note: string): Promise<Result> {
  const clean = [...new Set(ids)].filter((i) => Number.isInteger(i) && i > 0);
  const text = note.trim();
  if (!clean.length) return { ok: false, message: "Pick at least one drive." };
  if (clean.length > MAX_BULK) return { ok: false, message: `Pick ${MAX_BULK} drives or fewer at a time.` };
  if (!text || text.length > 200) return { ok: false, message: "Write a note of up to 200 characters." };
  try {
    const starts = await read<{ day: string; seconds: number }>(
      `select (start_date at time zone 'UTC' at time zone $2)::date::text as day,
              extract(epoch from (start_date at time zone 'UTC' at time zone $2)::time)::int as seconds
         from drives where id = any($1::int[]) order by start_date`,
      [clean, TZ],
    );
    if (!starts.length) return { ok: false, message: "Those drives could not be found." };
    await write(
      "insert into journal.bookmarks(day, seconds, note) select t.d, t.s, $3 from unnest($1::date[], $2::int[]) as t(d, s)",
      [starts.map((r) => r.day), starts.map((r) => r.seconds), text],
    );
    revalidatePath("/mind/bookmarks");
    refresh();
    return { ok: true, message: `Bookmarked ${starts.length} ${starts.length === 1 ? "drive" : "drives"}.` };
  } catch (e) {
    console.error("[bookmark drives]", e);
    return { ok: false, message: "Couldn't save the bookmarks." };
  }
}

/** Item 33: one tag for many drives. Always a manual tag, so rules and school runs never undo it. */
export async function tagDrives(ids: number[], tag: "uber" | "family" | "personal" | "clear"): Promise<Result> {
  const clean = [...new Set(ids)].filter((i) => Number.isInteger(i) && i > 0).slice(0, 500);
  if (!clean.length) return { ok: false, message: "Pick at least one drive." };
  if (!["uber", "family", "personal", "clear"].includes(tag)) return { ok: false, message: "Unknown tag." };
  try {
    if (tag === "clear") await write("delete from journal.drive_tags where drive_id = any($1::int[])", [clean]);
    else
      await write(
        `insert into journal.drive_tags (drive_id, tag, source)
         select unnest($1::int[]), $2, 'manual'
         on conflict (drive_id) do update set tag = excluded.tag, source = 'manual', updated_at = now()`,
        [clean, tag],
      );
    refresh();
    return { ok: true, message: tag === "clear" ? "Tags cleared." : `Tagged ${clean.length} ${clean.length === 1 ? "drive" : "drives"}.` };
  } catch (e) {
    console.error("[tag drives]", e);
    return { ok: false, message: "Couldn't save the tags." };
  }
}

/** Item 38: the note on a drive. An empty note removes it. */
export async function saveDriveNote(_: FormState, form: FormData): Promise<FormState> {
  const id = Number(form.get("id"));
  const body = String(form.get("body") ?? "").trim();
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "Unknown drive." };
  if (body.length > 4000) return { ok: false, message: "Keep notes under 4,000 characters." };
  try {
    if (!body) await write("delete from journal.drive_notes where drive_id = $1", [id]);
    else
      await write(
        `insert into journal.drive_notes (drive_id, body) values ($1, $2)
         on conflict (drive_id) do update set body = excluded.body, updated_at = now()`,
        [id, body],
      );
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[drive note]", e);
    return { ok: false, message: "Couldn't save the note." };
  }
}

export async function removePhoto(kind: Kind, id: number): Promise<Result> {
  if (!Number.isInteger(id)) return { ok: false, message: "Unknown photo." };
  try {
    await deletePhoto(kind, id);
    refresh();
    return { ok: true, message: "Removed" };
  } catch (e) {
    console.error("[photo remove]", e);
    return { ok: false, message: "Couldn't remove the photo." };
  }
}

// ---------- item 32: tag rules ----------

const TIME = /^([01]?\d|2[0-3]):[0-5]\d$/;
const pad = (t: string) => t.padStart(5, "0");

type Parsed = { error: string; rule?: undefined } | { error?: undefined; rule: { name: string; place: string; from_time: string; to_time: string; days: number[]; tag: "uber" | "family" | "personal" } };

function parseRule(form: FormData): Parsed {
  const name = String(form.get("name") ?? "").trim() || "Rule";
  const place = String(form.get("place") ?? "").trim();
  const from = String(form.get("from_time") ?? "");
  const to = String(form.get("to_time") ?? "");
  const tag = String(form.get("tag") ?? "");
  const days = String(form.get("days") ?? "")
    .split(",")
    .map(Number)
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (!place) return { error: "Say which place the drive starts at." };
  if (!TIME.test(from) || !TIME.test(to)) return { error: "Times look like 07:30." };
  if (!days.length) return { error: "Pick at least one day." };
  if (!["uber", "family", "personal"].includes(tag)) return { error: "Pick a tag." };
  return { rule: { name: name.slice(0, 60), place: place.slice(0, 80), from_time: pad(from), to_time: pad(to), days: [...new Set(days)].sort(), tag: tag as "uber" | "family" | "personal" } };
}

export async function saveRule(_: FormState, form: FormData): Promise<FormState> {
  const p = parseRule(form);
  if (p.error !== undefined) return { ok: false, message: p.error };
  const id = Number(form.get("id"));
  const r = p.rule;
  try {
    if (Number.isInteger(id) && id > 0)
      await write("update journal.tag_rules set name=$2, place=$3, from_time=$4, to_time=$5, days=$6, tag=$7 where id=$1", [id, r.name, r.place, r.from_time, r.to_time, r.days, r.tag]);
    else await write("insert into journal.tag_rules (name, place, from_time, to_time, days, tag) values ($1,$2,$3,$4,$5,$6)", [r.name, r.place, r.from_time, r.to_time, r.days, r.tag]);
    const n = await applyTagRules().catch(() => 0);
    refresh();
    return { ok: true, message: n ? `Saved. ${n} past ${n === 1 ? "drive" : "drives"} tagged.` : "Saved" };
  } catch (e) {
    console.error("[rule]", e);
    return { ok: false, message: "Couldn't save the rule." };
  }
}

export async function setRuleEnabled(id: number, enabled: boolean): Promise<Result> {
  try {
    await write("update journal.tag_rules set enabled = $2 where id = $1", [id, enabled]);
    if (enabled) await applyTagRules().catch(() => 0);
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[rule toggle]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

export async function deleteRule(id: number): Promise<Result> {
  try {
    await write("delete from journal.tag_rules where id = $1", [id]);
    refresh();
    return { ok: true, message: "Removed" };
  } catch (e) {
    console.error("[rule delete]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}

/** What a rule would match, before it is saved. */
export async function previewRuleAction(form: FormData) {
  const p = parseRule(form);
  if (p.error !== undefined) return { ok: false as const, message: p.error };
  const r = await previewRule(p.rule);
  return {
    ok: true as const,
    count: r.count,
    tagged: r.tagged,
    sample: r.sample.map((d) => `${d.start.toLocaleDateString("en-CA", { day: "numeric", month: "short", timeZone: "UTC" })}: ${(d.from ?? "?").split(",")[0]} → ${(d.to ?? "?").split(",")[0]}`),
  };
}
