"use server";

import { type ReachAnswer, type ReachPlace, reachAnswer, reachPlaces } from "@/server/reach";

/** Read-only: the list of places for "Can I make it?". */
export async function reachPlacesAction(): Promise<ReachPlace[]> {
  try {
    return await reachPlaces();
  } catch (e) {
    console.error("[reach places]", e);
    return [];
  }
}

export async function reachAnswerAction(key: string): Promise<ReachAnswer | { error: string }> {
  try {
    return await reachAnswer(String(key).slice(0, 40));
  } catch (e) {
    console.error("[reach answer]", e);
    return { error: "Couldn't work that out." };
  }
}
