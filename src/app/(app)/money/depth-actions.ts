"use server";

import { revalidatePath } from "next/cache";

import { read, write } from "@/server/db";

type Result = { ok: boolean; message: string };
const refresh = () => revalidatePath("/", "layout");
const day = (s: unknown) => (typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
const num = (s: unknown) => {
  const t = String(s ?? "").replace(/[,$\s]/g, "");
  const n = Number(t);
  return t !== "" && Number.isFinite(n) ? n : null;
};

/** The car's market value on a date, typed in by the owner. There is no look-up service. */
export async function addCarValue(date: string, value: string, note: string): Promise<Result> {
  const d = day(date);
  const v = num(value);
  if (!d) return { ok: false, message: "Pick the date of the value." };
  if (v == null || v < 0 || v > 500_000) return { ok: false, message: "Enter a value from $0 to $500,000." };
  try {
    await write("insert into journal.car_values (on_date, value, note) values ($1, $2, $3)", [d, v, note.trim().slice(0, 200) || null]);
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[car value]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

export async function deleteCarValue(id: number): Promise<Result> {
  try {
    await write("update journal.car_values set deleted_at = now() where id = $1", [id]);
    refresh();
    return { ok: true, message: "Removed" };
  } catch (e) {
    console.error("[car value delete]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}

/** Up to six envelopes with a target each. They only change how the jar's balance is shown. */
export async function addEnvelope(name: string, target: string): Promise<Result> {
  const n = name.trim().slice(0, 40);
  const t = num(target);
  if (!n) return { ok: false, message: "Name the envelope." };
  if (t == null || t <= 0 || t > 1_000_000) return { ok: false, message: "Enter a target above $0." };
  try {
    const [c] = await read<{ n: number }>("select count(*)::int as n from journal.envelopes where deleted_at is null");
    if ((c?.n ?? 0) >= 6) return { ok: false, message: "Six envelopes is the limit. Remove one first." };
    await write("insert into journal.envelopes (name, target, sort) values ($1, $2, (select coalesce(max(sort), 0) + 1 from journal.envelopes))", [n, t]);
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[envelope]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

export async function deleteEnvelope(id: number): Promise<Result> {
  try {
    await write("update journal.envelopes set deleted_at = now() where id = $1", [id]);
    refresh();
    return { ok: true, message: "Removed" };
  } catch (e) {
    console.error("[envelope delete]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}
