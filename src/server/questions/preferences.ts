import "server-only";

import { writeTx } from "../db";

export type QuestionPreferences = { recent: string[]; pinned: string[] };

export function questionPreferences(value: unknown): QuestionPreferences {
  const obj = (value ?? {}) as Partial<QuestionPreferences>;
  const ids = (list: unknown) =>
    Array.isArray(list) ? [...new Set(list.filter((id): id is string => typeof id === "string"))] : [];
  return { recent: ids(obj.recent).slice(0, 5), pinned: ids(obj.pinned) };
}

/** Serialize updates across tabs and devices by locking the single settings row. */
export async function saveQuestionPreference(id: string, change: { recent: true } | { pinned: boolean }) {
  return writeTx(async (q) => {
    await q(
      "insert into journal.settings (key,value) values ('questions_preferences','{}'::jsonb) on conflict do nothing",
    );
    const [row] = await q<{ value: unknown }>(
      "select value from journal.settings where key='questions_preferences' for update",
    );
    const next = questionPreferences(row?.value);
    if ("recent" in change) next.recent = [id, ...next.recent.filter((key) => key !== id)].slice(0, 5);
    else if (change.pinned) next.pinned = [id, ...next.pinned.filter((key) => key !== id)];
    else next.pinned = next.pinned.filter((key) => key !== id);
    await q(
      "update journal.settings set value=$1::jsonb,updated_at=now() where key='questions_preferences' and value is distinct from $1::jsonb",
      [JSON.stringify(next)],
    );
    return next;
  });
}
