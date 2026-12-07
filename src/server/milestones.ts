import "server-only";

import { read, write } from "./db";
import { getHomeMoney } from "./money";

// L6: a full-screen card, shown once, at each milestone: every 10,000 km, the first $1,000 saved against gas,
// each quarter of the loan paid, and 100 Uber shifts. What was shown is remembered in journal.milestones.

export type Milestone = { key: string; label: string; detail: string; order: number };

const km = (n: number) => n.toLocaleString("en-CA");

/** Every milestone reached so far, from the same numbers the rest of the dashboard shows. */
export async function reachedMilestones(): Promise<Milestone[]> {
  const [m, odo, shifts] = await Promise.all([
    getHomeMoney(),
    read<{ odometer: number | null }>("select odometer::float as odometer from positions order by date desc limit 1"),
    read<{ n: number }>("select count(*)::int as n from journal.shifts where ended_at is not null"),
  ]);
  const out: Milestone[] = [];
  const odometer = odo[0]?.odometer ?? 0;
  for (let k = 10_000; k <= odometer; k += 10_000) out.push({ key: `km-${k}`, label: `${km(k)} km`, detail: `The odometer passed ${km(k)} km.`, order: k });
  const saved = m.contributions.gasSaved;
  if (saved >= 1000) out.push({ key: "gas-1000", label: "$1,000 saved against gas", detail: `Driving electric has saved about $${Math.round(saved).toLocaleString("en-CA")} compared with the ${m.basis.carName}.`, order: 2_000_000 });
  const L = m.goal.loan;
  const frac = L.months > 0 ? L.paidCount / L.months : 0;
  for (const q of [25, 50, 75, 100]) {
    if (frac >= q / 100) out.push({ key: `loan-${q}`, label: q === 100 ? "The loan is paid" : `${q}% of the loan paid`, detail: `${L.paidCount} of ${L.months} payments are done.`, order: 3_000_000 + q });
  }
  if ((shifts[0]?.n ?? 0) >= 100) out.push({ key: "shifts-100", label: "100 Uber shifts", detail: `${shifts[0].n} shifts logged.`, order: 4_000_000 });
  return out;
}

/** The one milestone to show now (the newest not yet shown). Older unshown ones are marked shown quietly, so a long backlog never floods the screen. */
let nothingUntil = 0;

export async function pendingMilestone(): Promise<Milestone | null> {
  // The layout asks on every page; when nothing was due a moment ago, do not recompute all the money numbers again.
  if (Date.now() < nothingUntil) return null;
  const [reached, done] = await Promise.all([reachedMilestones(), read<{ key: string }>("select key from journal.milestones")]);
  const seen = new Set(done.map((d) => d.key));
  const fresh = reached.filter((r) => !seen.has(r.key)).sort((a, b) => a.order - b.order);
  if (!fresh.length) {
    nothingUntil = Date.now() + 120_000;
    return null;
  }
  const show = fresh[fresh.length - 1];
  for (const q of fresh.slice(0, -1)) {
    await write("insert into journal.milestones (key, label, detail) values ($1, $2, $3) on conflict do nothing", [q.key, q.label, q.detail]);
  }
  return show;
}

export async function markMilestoneShown(m: { key: string; label: string; detail: string }) {
  await write("insert into journal.milestones (key, label, detail) values ($1, $2, $3) on conflict do nothing", [m.key, m.label, m.detail]);
}

export async function shownMilestones() {
  return read<{ key: string; label: string; detail: string | null; shown_at: Date }>("select key, label, detail, shown_at from journal.milestones order by shown_at desc, key");
}

/** The next milestones on the road, with what is left, for the medal cabinet. Same numbers as reachedMilestones. */
export async function upcomingMilestones(): Promise<{ key: string; label: string; left: string }[]> {
  const [m, odo, shifts] = await Promise.all([
    getHomeMoney(),
    read<{ odometer: number | null }>("select odometer::float as odometer from positions order by date desc limit 1"),
    read<{ n: number }>("select count(*)::int as n from journal.shifts where ended_at is not null"),
  ]);
  const out: { key: string; label: string; left: string }[] = [];
  const odometer = odo[0]?.odometer ?? 0;
  const nextKm = (Math.floor(odometer / 10_000) + 1) * 10_000;
  out.push({ key: `km-${nextKm}`, label: `${km(nextKm)} km`, left: `${km(Math.ceil(nextKm - odometer))} km to go` });
  if (m.contributions.gasSaved < 1000) out.push({ key: "gas-1000", label: "$1,000 saved against gas", left: `$${Math.round(1000 - m.contributions.gasSaved).toLocaleString("en-CA")} to go` });
  const L = m.goal.loan;
  const frac = L.months > 0 ? L.paidCount / L.months : 0;
  const q = [25, 50, 75, 100].find((x) => frac < x / 100);
  if (q) out.push({ key: `loan-${q}`, label: q === 100 ? "The loan is paid" : `${q}% of the loan paid`, left: `${Math.max(0, Math.ceil((q / 100) * L.months) - L.paidCount)} payments to go` });
  if ((shifts[0]?.n ?? 0) < 100) out.push({ key: "shifts-100", label: "100 Uber shifts", left: `${100 - (shifts[0]?.n ?? 0)} shifts to go` });
  return out;
}
