import "server-only";

import { cookies } from "next/headers";

/** True when the top bar's Ghost period switch is on (and never in Demo). */
export async function ghostPeriodOn(): Promise<boolean> {
  const jar = await cookies();
  return jar.get("journal-ghost-period")?.value === "on" && jar.get("demo")?.value !== "1";
}
