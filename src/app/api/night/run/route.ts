import { cookies } from "next/headers";

import { runNightShift } from "@/server/night-shift";

export const dynamic = "force-dynamic";

/** POST: run the night shift now (the same work as the nightly run). Refused while Demo mode is on, like every write. */
export async function POST() {
  try {
    if ((await cookies()).get("demo")?.value === "1") {
      return Response.json({ status: "failed", note: "Demo mode is on: nothing is saved." }, {
        status: 403,
        headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
      });
    }
    return Response.json(await runNightShift(true));
  } catch (e) {
    console.error("[night run]", e);
    return Response.json({ status: "failed", note: "Couldn't run it." }, { status: 500 });
  }
}
