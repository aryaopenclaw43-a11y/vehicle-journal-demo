"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export async function saveJourneyGap(form: FormData) {
  const gap = Number(form.get("gap"));
  const jar = await cookies();
  if (jar.get("demo")?.value !== "1" && Number.isInteger(gap) && gap >= 1 && gap <= 120) {
    jar.set("journey-gap", String(gap), { path: "/", sameSite: "lax", httpOnly: true, maxAge: 365 * 24 * 3600 });
  }
  redirect("/drives/routes/journeys");
}
