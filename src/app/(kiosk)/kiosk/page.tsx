import type { Metadata } from "next";

import { roomClock } from "@/lib/demo-clock";
import { getAlerts } from "@/server/alerts";
import { getTomorrowPlan } from "@/server/car-plan";
import { getGlance } from "@/server/car-glance";
import { getToday } from "@/server/home";

import { KioskScreen } from "./_screen";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Kiosk" };

/** The face query picks a kiosk display. */
export default async function KioskPage({ searchParams }: { searchParams: Promise<{ face?: string }> }) {
  const sp = await searchParams;
  const face = sp.face === "hologram" || sp.face === "clock" || sp.face === "garage3d" || sp.face === "flipdot" || sp.face === "command" ? sp.face : "classic";
  const [g, t, alerts, plan] = await Promise.all([
    getGlance().catch(() => null),
    getToday().catch(() => null),
    face === "hologram" ? getAlerts().catch(() => []) : Promise.resolve([]),
    face === "clock" ? getTomorrowPlan().catch(() => null) : Promise.resolve(null),
  ]);
  const clock = roomClock();
  const day = new Intl.DateTimeFormat("en-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(clock.now);
  return (
    <KioskScreen
      clock={clock}
      day={day}
      fallback={{ battery: g?.batteryPercent ?? null, range: g?.rangeKm ?? null }}
      today={t ? { km: t.km, kwh: t.kwh } : null}
      face={face}
      attention={alerts[0]?.title ?? null}
      departure={plan?.line ?? null}
    />
  );
}
