"use server";

import { revalidatePath } from "next/cache";

import { KINDS } from "@/lib/guardian";
import { write } from "@/server/db";
import { dropGuardianCache, loadState, saveState } from "@/server/guardian";

type Result = { ok: boolean; message: string };
const refresh = () => {
  dropGuardianCache();
  revalidatePath("/", "layout");
};

/** Opening the Guardian page marks every notice as seen, so Needs attention shows each one only once. */
export async function markGuardianSeen(): Promise<Result> {
  try {
    const s = await loadState();
    let changed = false;
    for (const r of Object.values(s.notices)) {
    if (r.seen) continue;
    r.seen = true;
    changed = true;
  }
    if (changed) {
      await saveState(s);
      refresh();
    }
    return { ok: true, message: "ok" };
  } catch (e) {
    console.error("[guardian seen]", e);
    return { ok: false, message: "Couldn't update." };
  }
}

export async function dismissNotice(id: string, dismissed: boolean): Promise<Result> {
  try {
    const s = await loadState();
    const r = s.notices[id];
    if (!r) return { ok: false, message: "That notice is gone." };
    r.dismissed = dismissed;
    r.seen = true;
    await saveState(s);
    refresh();
    return { ok: true, message: dismissed ? "Dismissed" : "Restored" };
  } catch (e) {
    console.error("[guardian dismiss]", e);
    return { ok: false, message: "Couldn't update." };
  }
}

/** The same switch pattern as the other alerts: a `guardian_<kind>` setting, on by default. */
export async function setGuardianKind(kind: string, on: boolean): Promise<Result> {
  if (!KINDS.some((k) => k.kind === kind)) return { ok: false, message: "Unknown watch." };
  try {
    await write(
      `insert into journal.settings (key, value) values ($1, $2::jsonb)
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [`guardian_${kind}`, JSON.stringify(on)],
    );
    refresh();
    return { ok: true, message: on ? "Watching again" : "Muted" };
  } catch (e) {
    console.error("[guardian kind]", e);
    return { ok: false, message: "Couldn't save." };
  }
}
