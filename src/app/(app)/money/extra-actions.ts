"use server";

import { revalidatePath } from "next/cache";

import { write } from "@/server/db";

export type Result = { ok: boolean; message: string };
export type FormState = Result | null;
const refresh = () => revalidatePath("/", "layout");
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const num = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(/[$,\s]/g, "");
  return s === "" ? null : Number(s);
};

// ---------- item 56: renewals ----------
export async function saveRenewal(_: FormState, form: FormData): Promise<FormState> {
  const id = Number(form.get("id"));
  const label = String(form.get("label") ?? "").trim().slice(0, 80);
  const due = String(form.get("due_on") ?? "");
  const amount = num(form.get("amount"));
  if (!label) return { ok: false, message: "Say what is being renewed." };
  if (!isDay(due)) return { ok: false, message: "Pick the due date." };
  if (amount != null && (!Number.isFinite(amount) || amount < 0 || amount > 100_000)) return { ok: false, message: "Check the amount." };
  try {
    if (Number.isInteger(id) && id > 0) await write("update journal.renewals set label=$2, due_on=$3, amount=$4 where id=$1", [id, label, due, amount]);
    else await write("insert into journal.renewals (label, due_on, amount) values ($1,$2,$3)", [label, due, amount]);
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[renewal]", e);
    return { ok: false, message: "Couldn't save." };
  }
}
export async function deleteRenewal(id: number): Promise<Result> {
  try {
    await write("delete from journal.renewals where id = $1", [id]);
    refresh();
    return { ok: true, message: "Removed" };
  } catch (e) {
    console.error("[renewal delete]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}

// ---------- item 63: budgets ----------
const CATS = ["tires", "washes", "parking", "repairs", "insurance", "other", "winter_tires", "accessories", "tint", "maintenance"];
export async function saveBudget(_: FormState, form: FormData): Promise<FormState> {
  const category = String(form.get("category") ?? "");
  const cap = num(form.get("monthly_cap"));
  if (!CATS.includes(category)) return { ok: false, message: "Pick a category." };
  try {
    if (cap == null || cap === 0) await write("delete from journal.budgets where category = $1", [category]);
    else if (!Number.isFinite(cap) || cap < 0 || cap > 100_000) return { ok: false, message: "Check the amount." };
    else
      await write(
        "insert into journal.budgets (category, monthly_cap) values ($1, $2) on conflict (category) do update set monthly_cap = excluded.monthly_cap",
        [category, cap],
      );
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[budget]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

// ---------- item 61: resale value ----------
export async function saveValue(_: FormState, form: FormData): Promise<FormState> {
  const on = String(form.get("on_date") ?? "");
  const value = num(form.get("value"));
  if (!isDay(on)) return { ok: false, message: "Pick the date of the estimate." };
  if (value == null || !Number.isFinite(value) || value < 0 || value > 500_000) return { ok: false, message: "Type the estimated value." };
  try {
    await write("insert into journal.value_estimates (on_date, value) values ($1, $2)", [on, value]);
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[value]", e);
    return { ok: false, message: "Couldn't save." };
  }
}
export async function deleteValue(id: number): Promise<Result> {
  try {
    await write("delete from journal.value_estimates where id = $1", [id]);
    refresh();
    return { ok: true, message: "Removed" };
  } catch (e) {
    console.error("[value delete]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}
