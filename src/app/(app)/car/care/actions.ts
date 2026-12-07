"use server";

import { revalidatePath } from "next/cache";

import { CARE_KINDS, SPRING_LIST, WINTER_LIST } from "@/lib/care";
import { read, write } from "@/server/db";

type Result = { ok: boolean; message: string };
const refresh = () => revalidatePath("/", "layout");

/** One care entry. With "also add to the Ledger" and a cost, it makes a Ledger expense too and links the two. */
export async function addCare(kind: string, date: string, cost: string, note: string, alsoExpense: boolean): Promise<Result> {
  const k = CARE_KINDS.find((x) => x.value === kind);
  if (!k) return { ok: false, message: "Pick what you did." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, message: "Pick the date." };
  const t = cost.replace(/[,$\s]/g, "");
  const amount = t === "" ? null : Number(t);
  if (amount != null && (!Number.isFinite(amount) || amount < 0 || amount > 10_000)) return { ok: false, message: "Enter a cost from $0 to $10,000, or leave it empty." };
  const n = note.trim().slice(0, 200) || null;
  try {
    const [row] = await write<{ id: number }>("insert into journal.care_log (kind, done_on, cost, note) values ($1, $2, $3, $4) returning id", [kind, date, amount, n]);
    if (alsoExpense && amount != null && amount > 0) {
      const [ex] = await write<{ id: number }>("insert into journal.expenses (spent_on, category, amount, note) values ($1, $2, $3, $4) returning id", [date, k.expense, amount, `${k.label}${n ? `: ${n}` : ""}`]);
      await write("update journal.care_log set expense_id = $2 where id = $1", [row.id, ex.id]);
    }
    refresh();
    return { ok: true, message: alsoExpense && amount ? "Saved, and added to the Ledger" : "Saved" };
  } catch (e) {
    console.error("[care]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

/** Removes a care entry from the log. A Ledger expense made with it stays; remove it in the Ledger if you want it gone too. */
export async function deleteCare(id: number): Promise<Result> {
  try {
    await write("update journal.care_log set deleted_at = now() where id = $1", [id]);
    refresh();
    return { ok: true, message: "Removed from the log" };
  } catch (e) {
    console.error("[care delete]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}

type Saved = { done?: string[]; dismissed?: boolean };
async function load(season: string): Promise<Saved> {
  const [row] = await read<{ value: Saved }>("select value from journal.settings where key = $1", [`checklist_${season}`]);
  return row?.value ?? {};
}
async function save(season: string, v: Saved) {
  await write("insert into journal.settings (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()", [`checklist_${season}`, JSON.stringify(v)]);
}
const valid = (season: string) => /^(winter|spring)-\d{4}$/.test(season);

/** A tick on the winter or spring list, kept per season. */
export async function tickItem(season: string, id: string, on: boolean): Promise<Result> {
  const list = season.startsWith("winter") ? WINTER_LIST : SPRING_LIST;
  if (!valid(season) || !list.some((i) => i.id === id)) return { ok: false, message: "Unknown item." };
  try {
    const s = await load(season);
    const done = new Set(s.done ?? []);
    if (on) done.add(id);
    else done.delete(id);
    await save(season, { ...s, done: [...done] });
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[checklist]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

export async function dismissChecklist(season: string): Promise<Result> {
  if (!valid(season)) return { ok: false, message: "Unknown list." };
  try {
    const s = await load(season);
    await save(season, { ...s, dismissed: true });
    refresh();
    return { ok: true, message: "Dismissed" };
  } catch (e) {
    console.error("[checklist dismiss]", e);
    return { ok: false, message: "Couldn't save." };
  }
}
