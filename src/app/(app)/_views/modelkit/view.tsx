import { getMoneyPage } from "@/server/money";

import { ModelKit } from "./kit";

export async function ModelKitView() {
  const money = await getMoneyPage().catch(() => null);
  return <ModelKit paidPct={money ? Math.max(0, Math.min(100, money.home.goal.pct * 100)) : null} />;
}
