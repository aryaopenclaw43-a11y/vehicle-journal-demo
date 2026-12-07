import "server-only";

import os from "node:os";

import { backupStatus, packStatus } from "./backup-status";
import { read } from "./db";
import { getDataGaps } from "./data-gaps";
import { TZ } from "./journal-data";
import { snapshot } from "./live";
import { mergeOutages } from "./outage";

export type HostStatus = {
  at: string;
  bootAt: string | null;
  disk: { drive: string; freeGB: number; totalGB: number };
  power: { hasBattery: boolean; onBattery: boolean; percent: number | null; onBatterySince: string | null };
  containersMB: number;
};

export async function hostStatus(): Promise<{ s: HostStatus | null; stale: boolean; ageMin: number | null }> {
  return { s: null, stale: false, ageMin: null };
}

const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });

export async function getEngineRoom() {
  const [host, backup, pack, [dbRow], [first], gaps] = await Promise.all([
    hostStatus(),
    backupStatus(),
    packStatus(),
    read<{ bytes: string }>("select pg_database_size(current_database())::text as bytes"),
    read<{ d: Date | null }>("select min(date) as d from positions"),
    getDataGaps(31).catch(() => []),
  ]);
  const dbMB = Number(dbRow?.bytes ?? 0) / 1_048_576;
  const months = first?.d ? Math.max(1, (Date.now() - first.d.getTime()) / (30.44 * 86_400_000)) : null;
  const growthMBperMonth = months ? dbMB / months : null;
  const freeMB = host.s ? host.s.disk.freeGB * 1024 : null;
  const yearsRoom = freeMB != null && growthMBperMonth && growthMBperMonth > 0 ? freeMB / growthMBperMonth / 12 : null;

  // The last 30 days as a strip: the share of each day that was recorded (outside an outage of an hour or more).
  const outages = mergeOutages(gaps);
  const strip = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.now() - (29 - i) * 86_400_000);
    const key = day(d);
    const from = Date.parse(`${key}T00:00:00Z`);
    const to = from + 86_400_000;
    const down = outages.reduce((s, o) => s + Math.max(0, Math.min(o.end.getTime(), to) - Math.max(o.start.getTime(), from)), 0);
    return { day: key, upPct: Math.max(0, 100 - (down / 86_400_000) * 100), downMin: Math.round(down / 60_000) };
  });

  const live = snapshot();
  const lastMsg = live.lastMessageAt ? (Date.now() - new Date(live.lastMessageAt).getTime()) / 1000 : null;
  const mem = process.memoryUsage().rss / 1_048_576;
  return {
    host, backup: { state: backup.state, hours: backup.at ? (Date.now() - backup.at.getTime()) / 3_600_000 : null }, pack: { state: pack.state, days: pack.days },
    dbMB, growthMBperMonth, yearsRoom, strip,
    feed: { connected: live.connected, seconds: lastMsg },
    mem: { containersMB: host.s?.containersMB ?? null, journalMB: mem },
    uptimeH: host.s?.bootAt ? (Date.now() - new Date(host.s.bootAt).getTime()) / 3_600_000 : os.uptime() / 3600,
    uptimeFromHost: !!host.s?.bootAt,
    machine: "Demo container",
  };
}
export type EngineRoom = Awaited<ReturnType<typeof getEngineRoom>>;

/** Plain warnings for Needs attention: disk under 15% free, on battery over an hour, restarted overnight. */
export async function engineWarnings() {
  const h = await hostStatus();
  const out: { id: string; level: "warn" | "info"; title: string; detail: string; href: string }[] = [];
  if (!h.s || h.stale) return out;
  const free = (h.s.disk.freeGB / h.s.disk.totalGB) * 100;
  if (free < 15) out.push({ id: "engine-disk", level: "warn", title: `The laptop's disk is ${Math.round(free)}% free`, detail: `${h.s.disk.freeGB} GB are free of ${h.s.disk.totalGB} GB. The dashboard's data grows every day; free some space before it runs out.`, href: "/settings/engine-room" });
  if (h.s.power.onBattery && h.s.power.onBatterySince && Date.now() - new Date(h.s.power.onBatterySince).getTime() > 3_600_000) {
    out.push({ id: "engine-battery", level: "info", title: "The laptop has been on battery for over an hour", detail: `It is at ${h.s.power.percent ?? "?"}%. Plug it in so the dashboard keeps recording.`, href: "/settings/engine-room" });
  }
  if (h.s.bootAt) {
    const boot = new Date(h.s.bootAt);
    const hourLocal = Number(boot.toLocaleString("en-CA", { hour: "numeric", hour12: false, timeZone: TZ })) % 24;
    if (Date.now() - boot.getTime() < 14 * 3_600_000 && (hourLocal >= 22 || hourLocal < 6)) {
      out.push({ id: `engine-restart-${day(boot)}`, level: "info", title: "The laptop restarted overnight", detail: "Usually Windows Update. Check the Outages list; the Keeping it alive page shows how to stop updates restarting it during the day.", href: "/settings/engine-room" });
    }
  }
  return out;
}
