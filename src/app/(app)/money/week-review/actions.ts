"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { setWeekClosed } from "@/server/week-closures";

export async function changeWeek(week: string, closed: boolean): Promise<boolean> {
  if (typeof week !== "string" || typeof closed !== "boolean" || (await cookies()).get("demo")?.value === "1") return false;
  try {
    await setWeekClosed(week, closed);
    revalidatePath("/money/entries");
    revalidatePath("/money/week-review");
    return true;
  } catch {
    return false;
  }
}
