"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { validDay } from "@/lib/timeline";
import { today } from "@/server/journal-data";

export async function setRewind(form: FormData) {
  const value = form.get("day");
  const jar = await cookies();
  if (value === "today" || value === today()) {
    jar.delete("journal-rewind");
  } else if (typeof value === "string" && validDay(value) && value <= today() && jar.get("demo")?.value !== "1") {
    jar.set("journal-rewind", value, { path: "/", sameSite: "lax", httpOnly: true });
  }
  refresh();
}

export async function setTimeOptions(form: FormData) {
  const jar = await cookies();
  if (jar.get("demo")?.value === "1") return;
  for (const option of ["time-rail", "ghost-period"]) {
    const value = form.get(option);
    if (value === "on" || value === "off") {
      jar.set(`journal-${option}`, value, { path: "/", sameSite: "lax", httpOnly: true, maxAge: 31536000 });
    }
  }
  refresh();
}
