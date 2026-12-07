import "server-only";

import { type EquityView, equity } from "@/lib/equity";
import { billForecast } from "@/lib/forecast";
import { loanSchedule } from "@/lib/loan";
import type { PlanInput } from "@/lib/planner";

import { read } from "./db";
import { getCharges, today } from "./journal-data";
import type { MoneyPage } from "./money";

export type CarValue = { id: number; on_date: string; value: number; note: string | null };

export async function getCarValues(): Promise<CarValue[]> {
  return read<CarValue>("select id, on_date::text, value::float as value, note from journal.car_values where deleted_at is null order by on_date, id");
}

/** The equity line, from the owner's entered values and the regular loan schedule. Null until a value is entered. */
export async function getEquity(page: MoneyPage): Promise<{ view: EquityView | null; values: CarValue[] }> {
  const values = await getCarValues();
  const L = page.home.goal.loan;
  const rows = loanSchedule({ principal: L.principal, ratePct: L.ratePct, payment: L.payment, firstPayment: L.firstPayment });
  const view = equity(values.map((v) => ({ date: v.on_date, value: v.value })), rows, L.principal, page.planner as unknown as PlanInput, today());
  return { view, values };
}

export type Envelope = { id: number; name: string; target: number };
export async function getEnvelopes(): Promise<Envelope[]> {
  return read<Envelope>("select id, name, target::float as target from journal.envelopes where deleted_at is null order by sort, id");
}

/** This month's home charging so far against the owner's usual pattern for the days left. Null under 28 days of history. */
export async function getBillForecast(month: { kwhSoFar: number; billSoFar: number; rate: number | null }) {
  const charges = await getCharges();
  const history = new Map<string, number>();
  for (const c of charges) if (c.atHome) history.set(c.day, (history.get(c.day) ?? 0) + c.used);
  const now = today();
  const [y, m] = [Number(now.slice(0, 4)), Number(now.slice(5, 7))];
  const monthEnd = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  // The first day any charge was recorded anywhere counts as the start of usable history (all sessions, not only home).
  const firstAny = charges[0]?.day;
  if (firstAny && !history.has(firstAny)) history.set(firstAny, 0);
  const f = billForecast(history, now, monthEnd, month.kwhSoFar);
  if (!f || month.rate == null) return null;
  return { ...f, soFar: month.billSoFar, bill: f.kwh * month.rate, low: f.kwhLow * month.rate, high: f.kwhHigh * month.rate };
}
