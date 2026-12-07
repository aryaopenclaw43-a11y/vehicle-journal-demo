"use server";

import { revalidatePath } from "next/cache";

import { EXPENSE_LABELS, isEntryDay, type EntryState } from "@/lib/entry-confidence";
import { write } from "@/server/db";
import { saveEntry, type SavedEntryRow } from "@/server/entries";

export type FormState = EntryState;

const amountOf = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(/[$,\s]/g, ""));

function refresh() {
  revalidatePath("/", "layout");
}

export async function addEarnings(_: FormState, form: FormData): Promise<FormState> {
  return saveEarnings(form);
}

export async function updateEarnings(_: FormState, form: FormData): Promise<FormState> {
  const id = Number(form.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) return { ok: false, message: "Unknown entry." };
  return saveEarnings(form, id);
}

async function saveEarnings(form: FormData, id?: number): Promise<FormState> {
  const start = String(form.get("start") ?? "");
  const end = String(form.get("end") ?? "");
  const amount = amountOf(form.get("amount"));
  const tips = amountOf(form.get("tips"));
  const note = String(form.get("note") ?? "").trim().slice(0, 200) || null;
  if (!Number.isFinite(tips) || tips < 0 || tips > 50_000) return { ok: false, message: "Check the tips amount." };
  if (!isEntryDay(start) || !isEntryDay(end)) return { ok: false, message: "Pick the first and last day." };
  if (end < start) return { ok: false, message: "The last day is before the first day." };
  if (!Number.isFinite(amount) || amount < 0 || (id == null && amount === 0) || amount > 50_000) return { ok: false, message: "Enter the amount you earned." };
  try {
    const values = [start, end, amount, tips, note];
    const sql = id == null
      ? "insert into journal.uber_earnings (period_start, period_end, amount, tips, note) values ($1, $2, $3, $4, $5)"
      : "update journal.uber_earnings set period_start = $1, period_end = $2, amount = $3, tips = $4, note = $5 where id = $6";
    return await saveEntry({ kind: "earnings", start, end, amount, key: id }, form.get("confirm") === "1", async (q) => {
      const [row] = await q<SavedEntryRow>(
        sql + " returning id::text as key, period_start::text as start, period_end::text as end, amount, tips, note, created_at as added, null::text as category",
        id == null ? values : [...values, id],
      );
      if (!row) throw new Error("Missing earnings entry");
      return row;
    }, id == null ? "Earnings added" : "Earnings updated");
  } catch (e) {
    console.error("[earnings]", e);
    return { ok: false, message: "Couldn't save the earnings entry." };
  }
}

export async function addExpense(_: FormState, form: FormData): Promise<FormState> {
  return saveExpense(form);
}

export async function updateExpense(_: FormState, form: FormData): Promise<FormState> {
  const id = Number(form.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) return { ok: false, message: "Unknown entry." };
  return saveExpense(form, id);
}

async function saveExpense(form: FormData, id?: number): Promise<FormState> {
  const day = String(form.get("day") ?? "");
  const category = String(form.get("category") ?? "");
  const amount = amountOf(form.get("amount"));
  const note = String(form.get("note") ?? "").trim().slice(0, 200) || null;
  if (!isEntryDay(day)) return { ok: false, message: "Pick the date." };
  if (!Object.hasOwn(EXPENSE_LABELS, category)) return { ok: false, message: "Pick a category." };
  if (!Number.isFinite(amount) || amount < 0 || (id == null && amount === 0) || amount > 100_000) return { ok: false, message: "Enter the amount." };
  try {
    const values = [day, category, amount, note];
    const sql = id == null
      ? "insert into journal.expenses (spent_on, category, amount, note) values ($1, $2, $3, $4)"
      : "update journal.expenses set spent_on = $1, category = $2, amount = $3, note = $4 where id = $5";
    return await saveEntry({ kind: "expenses", start: day, end: day, amount, key: id }, form.get("confirm") === "1", async (q) => {
      const [row] = await q<SavedEntryRow>(
        sql + " returning id::text as key, spent_on::text as start, spent_on::text as end, category, amount, note, created_at as added, 0 as tips",
        id == null ? values : [...values, id],
      );
      if (!row) throw new Error("Missing expense entry");
      return row;
    }, id == null ? "Expense added" : "Expense updated");
  } catch (e) {
    console.error("[expense]", e);
    return { ok: false, message: "Couldn't save the expense entry." };
  }
}

export async function removeEntry(_: FormState, form: FormData): Promise<FormState> {
  const table = form.get("table") === "expenses" ? "journal.expenses" : form.get("table") === "earnings" ? "journal.uber_earnings" : null;
  const id = Number(form.get("id"));
  if (!table || !Number.isInteger(id)) return { ok: false, message: "Unknown entry." };
  try {
    await write(`delete from ${table} where id = $1`, [id]);
    refresh();
    return { ok: true, message: "Removed." };
  } catch (e) {
    console.error("[remove]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}
