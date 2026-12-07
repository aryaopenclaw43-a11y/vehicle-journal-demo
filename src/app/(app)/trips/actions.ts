"use server";

import { revalidatePath } from "next/cache";

import { tagSession } from "@/server/sessions";

const TAGS = ["uber", "family", "personal", "clear"] as const;

export async function setSessionTag(sessionId: number, tag: (typeof TAGS)[number]) {
  if (!Number.isInteger(sessionId) || !TAGS.includes(tag)) return { ok: false, message: "Unknown session or tag." };
  try {
    await tagSession(sessionId, tag);
    revalidatePath("/", "layout");
    return { ok: true, message: tag === "clear" ? "Tag cleared." : "Tagged." };
  } catch (e) {
    console.error("[tag]", e);
    return { ok: false, message: "Couldn't save the tag." };
  }
}
