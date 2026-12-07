import "server-only";

import { read } from "./db";
import { TZ } from "./journal-data";
import { upsertNote, vaultWrite, wiki } from "./vault/files";

export type Wish = { id: number; body: string; page: string | null; status: "open" | "work_order" | "done"; created: string };

export async function listWishes(): Promise<Wish[]> {
  const rows = await read<{ id: number; body: string; page: string | null; status: Wish["status"]; created_at: Date }>(
    "select id, body, page, status, created_at from journal.wishes where deleted_at is null order by created_at desc, id desc limit 300",
  );
  return rows.map((r) => ({ id: r.id, body: r.body, page: r.page, status: r.status, created: r.created_at.toLocaleDateString("en-CA", { timeZone: TZ, month: "short", day: "numeric", year: "numeric" }) }));
}

const WORD = { open: "open", work_order: "in a work order", done: "done" } as const;

/** Mirrors the wish list into the vault: Notes/Wishes. Only the managed region is rewritten; the owner's own notes stay. Never fails the save. */
export async function mirrorWishes() {
  try {
    const wishes = await listWishes();
    const lines = wishes.length ? wishes.map((w) => `- [${w.status === "done" ? "x" : " "}] ${w.body.replace(/\s+/g, " ")} (${w.created}${w.page ? `, from ${w.page}` : ""}, ${WORD[w.status]})`) : ["No wishes yet."];
    await vaultWrite(() => upsertNote({ id: "Notes/Wishes", kind: "note", title: "Wishes", body: `Back to ${wiki("Home")}.\n\n${lines.join("\n")}` }));
  } catch (e) {
    console.error("[wishes vault]", (e as Error).message);
  }
}
