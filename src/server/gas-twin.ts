import "server-only";

import { getMoneyPage } from "./money";

/** Month by month since the goal started: electricity actually paid against the fuel the comparison car would have bought. */
export async function getGasTwin() {
  const page = await getMoneyPage();
  const set = page.home.inputs.settings as Record<string, unknown>;
  const rav = set.compare_default === "rav4";
  const l100 = rav ? page.compare.rav4L : page.compare.civicL;
  const rows = page.months.map((m) => ({
    month: m.month,
    km: m.km,
    elec: m.electricity,
    gas: rav ? m.rav4Gas : m.civicGas,
    litres: (m.km * l100) / 100,
  }));
  const total = rows.reduce((a, r) => ({ km: a.km + r.km, elec: a.elec + r.elec, gas: a.gas + r.gas, litres: a.litres + r.litres }), { km: 0, elec: 0, gas: 0, litres: 0 });
  return { rows, total, car: String(page.home.basis.carName), l100 };
}
export type GasTwin = Awaited<ReturnType<typeof getGasTwin>>;
