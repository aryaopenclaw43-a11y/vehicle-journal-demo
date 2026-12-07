"use server";

import { revalidatePath } from "next/cache";
import { FIELDS, parseField } from "@/lib/settings-schema";
import { planSettings, SETTING_KEYS, type PlanSettings } from "@/lib/whatif";
import { writeTx } from "@/server/db";
import { getMoneyPage } from "@/server/money";

export async function saveScenarioPlan(expected: PlanSettings, proposed: PlanSettings) {
  const keys = Object.keys(SETTING_KEYS) as (keyof PlanSettings)[];
  const changes = keys.filter((key) => proposed[key] !== expected[key]);
  if (!changes.length) return { ok: false, message: "There are no planner settings to change." };
  for (const key of changes) {
    const field = FIELDS.get(SETTING_KEYS[key])!;
    if (typeof proposed[key] !== "number" || !Number.isFinite(proposed[key])) return { ok: false, message: `Check ${field.label.toLowerCase()}.` };
    const parsed = parseField(field, String(proposed[key]));
    if (!parsed.ok) return { ok: false, message: parsed.message };
  }
  try {
    const saved = await writeTx(async (q) => {
      await q("lock table journal.settings in share row exclusive mode");
      const current = planSettings((await getMoneyPage()).planner);
      if (keys.some((key) => current[key] !== expected[key])) return false;
      for (const key of changes) await q(
        `insert into journal.settings (key, value) values ($1, $2::jsonb)
           on conflict (key) do update set value = excluded.value, updated_at = now()`,
        [SETTING_KEYS[key], JSON.stringify(proposed[key])],
      );
      return true;
    });
    if (!saved) return { ok: false, message: "The current plan changed. Reload the Playground and review it again." };
    revalidatePath("/", "layout");
    return { ok: true, message: "Planner settings saved." };
  } catch (error) {
    console.error("[playground save]", error);
    return { ok: false, message: "Couldn't save the planner settings." };
  }
}
