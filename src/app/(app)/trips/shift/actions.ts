"use server";

import { type ClosingCard, getClosingCard } from "@/server/shift";

/** Facts for the closing card of a shift that has just ended. Reads only. */
export async function closingCard(id: number): Promise<ClosingCard | null> {
  if (!Number.isInteger(id)) return null;
  try {
    return await getClosingCard(id);
  } catch (e) {
    console.error("[closing card]", e);
    return null;
  }
}
