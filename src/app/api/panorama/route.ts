import { cookies } from "next/headers";

import { getHighwaySigns } from "@/server/money-instruments";
import { getCarSnapshot } from "@/server/snapshot";
import { getShifts } from "@/server/uber";

/** The few facts the Panorama strip shows (work order 8, item 136): saved battery, range and outside temperature, the next loan payment, and the open shift. Null in Demo. */
export async function GET() {
  const options = { headers: { "Cache-Control": "private, no-store" } };
  if ((await cookies()).get("demo")?.value === "1") return Response.json(null, options);
  try {
    const [snapshot, signs, shifts] = await Promise.all([
      getCarSnapshot(),
      getHighwaySigns().catch(() => []),
      getShifts(5).catch(() => []),
    ]);
    const saved = snapshot.saved;
    const loan = signs.find((s) => s.id === "loan") ?? null;
    const open = shifts.find((s) => !s.endedAt) ?? null;
    return Response.json(
      {
        battery: saved.battery,
        range: saved.range,
        outside: saved.outside,
        at: saved.atLabel,
        loanDays: loan ? loan.days : null,
        shiftSince: open ? open.startedAt.toISOString() : null,
      },
      options,
    );
  } catch {
    return Response.json(null, { ...options, status: 503 });
  }
}
