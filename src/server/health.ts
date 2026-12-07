import "server-only";

import { read } from "./db";

export type HealthState = "ok" | "warn" | "bad" | "na";
export type HealthLine = { id: string; label: string; state: HealthState; value: string; fix: string };

export async function getHealthLines(): Promise<HealthLine[]> {
  const database = await read("select 1").then(() => true, () => false);
  return [
    { id: "db", label: "Demo database", state: database ? "ok" : "bad",
      value: database ? "Ready" : "Unavailable", fix: "Check the demo Compose services." },
    { id: "feed", label: "Vehicle feed", state: "na", value: "Simulated", fix: "" },
  ];
}
