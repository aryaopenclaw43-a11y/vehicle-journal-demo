"use server";

import { revalidatePath } from "next/cache";

import { markMilestoneShown } from "@/server/milestones";

/** L6: the card has been seen, so it never shows again. The text is looked up again on the server, not trusted from the page. */
export async function dismissMilestone(key: string): Promise<void> {
  const { reachedMilestones } = await import("@/server/milestones");
  const m = (await reachedMilestones()).find((x) => x.key === key);
  if (!m) return;
  await markMilestoneShown(m);
  revalidatePath("/", "layout");
}
