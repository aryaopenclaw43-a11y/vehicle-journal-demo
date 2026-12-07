import { getDailyForecast } from "@/server/home";
import { skyFor } from "@/lib/scenes";
import { getMoneyPage } from "@/server/money";
import type { CarSnapshot } from "@/server/snapshot";

import { roomClock } from "@/lib/demo-clock";
import { GarageHost } from "./room/garage-host";
import { GarageScene } from "./scene";

export async function GarageView({ snapshot, day }: { snapshot: CarSnapshot; day: boolean }) {
  const forecast = await getDailyForecast().catch(() => null);
  // The existing "paid off" figure (Money page) and the planned payoff date; with neither, the room shows the full garage.
  const money = await getMoneyPage().catch(() => null);
  const paid = money
    ? {
        pct: Math.max(0, Math.min(100, money.home.goal.pct * 100)),
        monthsElapsed: money.home.goal.monthsElapsed,
        endDate: money.planner.withPlan.ok ? (money.planner.withPlan.endDate ?? null) : null,
      }
    : null;
  return (
    <GarageHost snapshot={snapshot} paid={paid} weather={forecast?.code == null ? "cloud" : skyFor(forecast.code)}>
      <GarageScene snapshot={snapshot} day={day} code={forecast?.code ?? null} clock={roomClock()} paidPct={paid?.pct ?? null} monthsElapsed={paid?.monthsElapsed ?? null} />
    </GarageHost>
  );
}
