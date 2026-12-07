"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { isEntryDay, type EntryState } from "@/lib/entry-confidence";
import { write } from "@/server/db";
import { chargeEntryDay, saveEntry, type SavedEntryRow } from "@/server/entries";

export type FormState = EntryState;

const money = z.coerce.number().min(0, "Can't be negative").max(100_000, "That looks too big");
const id = z.coerce.number().int().positive();
const date = z.string().refine(isEntryDay, "Pick a valid date");
const noteOf = (form: FormData) => String(form.get("note") ?? "").trim().slice(0, 200) || null;

function done(message: string): FormState {
  revalidatePath("/", "layout");
  return { ok: true, message };
}
function fail(e: unknown): FormState {
  if (e instanceof z.ZodError) return { ok: false, message: e.issues[0]?.message ?? "Check the value" };
  console.error("[charging action]", e);
  return { ok: false, message: "Couldn't save. Check that the database is running." };
}

/** Exact amount paid for one charge. Empty clears it. */
export async function saveChargeCost(_: FormState, form: FormData): Promise<FormState> {
  try {
    const chargeId = id.parse(form.get("chargeId"));
    const raw = String(form.get("cost") ?? "").trim();
    if (raw === "") {
      await write("delete from journal.charge_costs where charging_process_id = $1", [chargeId]);
      return done("Cleared. Using the rate again.");
    }
    const cost = money.parse(raw);
    const day = await chargeEntryDay(chargeId);
    if (!day) return { ok: false, message: "Couldn't find this charge." };
    return await saveEntry({ kind: "chargeCost", start: day, end: day, amount: cost, key: chargeId }, form.get("confirm") === "1", async (q) => {
      const [row] = await q<SavedEntryRow>(
        `insert into journal.charge_costs (charging_process_id, cost, note) values ($1, $2, $3)
         on conflict (charging_process_id) do update set cost = excluded.cost, note = coalesce(excluded.note, charge_costs.note), updated_at = now()
         returning charging_process_id::text as key, cost as amount, note, updated_at as added, 0 as tips, null::text as category`,
        [chargeId, cost, noteOf(form)],
      );
      return { ...row, start: day, end: day };
    }, "Charging cost saved");
  } catch (e) {
    return fail(e);
  }
}

/** Price per kWh at one charging place. Empty clears it. */
export async function savePlaceRate(_: FormState, form: FormData): Promise<FormState> {
  try {
    const addressId = id.parse(form.get("addressId"));
    const raw = String(form.get("rate") ?? "").trim();
    if (raw === "") {
      await write("delete from journal.place_prices where address_id = $1", [addressId]);
      return done("Cleared. Using the default fast-charger rate.");
    }
    const rate = z.coerce.number().min(0).max(5, "Price per kWh looks too high").parse(raw);
    return await saveEntry({ kind: "placeRate", start: "", end: "", amount: rate, key: addressId }, form.get("confirm") === "1", async (q) => {
      const [row] = await q<SavedEntryRow>(
        `insert into journal.place_prices (address_id, price_per_kwh, note) values ($1, $2, $3)
         on conflict (address_id) do update set price_per_kwh = excluded.price_per_kwh, note = coalesce(excluded.note, place_prices.note), updated_at = now()
         returning address_id::text as key, price_per_kwh as amount, note, updated_at as added, 0 as tips, null::text as category`,
        [addressId, rate, noteOf(form)],
      );
      return { ...row, start: null, end: null };
    }, "Place rate saved");
  } catch (e) {
    return fail(e);
  }
}

/** New landlord price per kWh from a date on. Earlier months keep their old price. */
export async function saveLandlordRate(_: FormState, form: FormData): Promise<FormState> {
  try {
    const rate = z.coerce.number().min(0).max(5, "Price per kWh looks too high").parse(form.get("rate"));
    const from = date.parse(form.get("from"));
    return await saveEntry({ kind: "landlordRate", start: from, end: from, amount: rate }, form.get("confirm") === "1", async (q) => {
      const [row] = await q<SavedEntryRow>(
        `insert into journal.price_history (kind, price, effective_from, note) values ('landlord', $1, $2, coalesce($3, 'Set on the charging page'))
         on conflict (kind, effective_from) do update set price = excluded.price, note = coalesce($3, price_history.note, excluded.note)
         returning id::text as key, effective_from::text as start, effective_from::text as end, price as amount, note, null::timestamptz as added, 0 as tips, null::text as category`,
        [rate, from, noteOf(form)],
      );
      return row;
    }, "Landlord price saved");
  } catch (e) {
    return fail(e);
  }
}

/** Home kWh from the Tesla app for days TeslaMate missed. Added to the landlord bill. */
export async function saveHomeEnergy(_: FormState, form: FormData): Promise<FormState> {
  try {
    const start = date.parse(form.get("start"));
    const end = date.parse(form.get("end"));
    if (end < start) return { ok: false, message: "The end date is before the start date." };
    if (start.slice(0, 7) !== end.slice(0, 7)) return { ok: false, message: "Keep one entry inside one month." };
    const kwh = z.coerce.number().positive("Enter the kWh").max(4999, "That looks too big").parse(form.get("kwh"));
    return await saveEntry({ kind: "homeEnergy", start, end, amount: kwh }, form.get("confirm") === "1", async (q) => {
      const [row] = await q<SavedEntryRow>(
        `insert into journal.home_energy (period_start, period_end, kwh, source, note) values ($1, $2, $3, 'Tesla app', $4)
         returning id::text as key, period_start::text as start, period_end::text as end, kwh as amount, note, created_at as added, 0 as tips, null::text as category`,
        [start, end, kwh, noteOf(form)],
      );
      return row;
    }, "Home charging added");
  } catch (e) {
    return fail(e);
  }
}

export async function deleteHomeEnergy(_: FormState, form: FormData): Promise<FormState> {
  try {
    await write("delete from journal.home_energy where id = $1", [id.parse(form.get("id"))]);
    return done("Removed.");
  } catch (e) {
    return fail(e);
  }
}
