"use client";

import { Disclosure, InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { Dial } from "@/components/kit/dial";
import { cn } from "@/lib/cn";
import type { EngineRoom } from "@/server/engine-room";
import type { NightRow } from "@/server/night-shift";

type G = { key: string; title: string; value: number; center: string; caption: string; tone: "good" | "accent" | "warn" | "info"; info: string; none?: boolean };

function gauges(e: EngineRoom): G[] {
  const h = e.host.s;
  const free = h ? (h.disk.freeGB / h.disk.totalGB) * 100 : null;
  const needScript = "Needs host-status.ps1 (see below).";
  return [
    { key: "disk", title: "Disk space free", value: free == null ? 0 : free / 100, center: free == null ? "–" : `${Math.round(free)}%`, caption: h ? `${h.disk.freeGB} GB of ${h.disk.totalGB} GB on ${h.disk.drive}` : needScript, tone: free != null && free < 15 ? "warn" : "good", info: "Free space on the laptop's C: drive, written by host-status.ps1. A warning appears in Needs attention under 15%.", none: free == null },
    { key: "db", title: "Database", value: e.yearsRoom == null ? 0 : Math.min(1, e.yearsRoom / 10), center: `${Math.round(e.dbMB)} MB`, caption: e.yearsRoom != null && e.growthMBperMonth ? `Grows about ${e.growthMBperMonth.toFixed(1)} MB a month. Room for about ${e.yearsRoom >= 100 ? "100+" : e.yearsRoom.toFixed(0)} years at this rate.` : `${e.growthMBperMonth ? `Grows about ${e.growthMBperMonth.toFixed(1)} MB a month.` : ""} ${needScript}`, tone: "accent", info: "The size of the database now, and its average growth per month since the first recorded position. The years of room divide the free disk space by that growth, so it is an estimate; it ignores everything else on the disk.", none: e.yearsRoom == null },
    { key: "mem", title: "Memory", value: e.mem.containersMB == null ? 0 : Math.min(1, e.mem.containersMB / 4096), center: e.mem.containersMB == null ? "–" : `${(e.mem.containersMB / 1024).toFixed(1)} GB`, caption: e.mem.containersMB == null ? `The dashboard itself uses ${Math.round(e.mem.journalMB)} MB. ${needScript}` : `Used by the four containers. The dashboard itself uses ${Math.round(e.mem.journalMB)} MB.`, tone: "info", info: "Memory used by TeslaMate, the database, Mosquitto, Grafana and the dashboard, summed by host-status.ps1. The dial is out of 4 GB, only to give it a scale.", none: e.mem.containersMB == null },
    { key: "up", title: "Laptop up for", value: Math.min(1, e.uptimeH / (24 * 30)), center: e.uptimeH >= 48 ? `${Math.round(e.uptimeH / 24)} d` : `${Math.round(e.uptimeH)} h`, caption: e.uptimeFromHost ? "Since the laptop last started." : `Since the dashboard container started. ${needScript}`, tone: "good", info: "How long since the laptop last restarted. The dial is out of 30 days. Many short uptimes mean Windows Update or a power cut keeps restarting it." },
    { key: "power", title: "Power", value: (h?.power.percent ?? 0) / 100, center: !h ? "–" : !h.power.hasBattery ? "Mains" : h.power.onBattery ? `${h.power.percent}%` : "Plugged in", caption: !h ? needScript : !h.power.hasBattery ? "This computer has no battery." : h.power.onBattery ? "On battery." : `Plugged in, battery ${h.power.percent}%.`, tone: h?.power.onBattery ? "warn" : "good", info: "Whether the laptop is on mains or battery, from host-status.ps1. A note appears in Needs attention after an hour on battery.", none: !h },
    { key: "backup", title: "Last backup", value: e.backup.hours == null ? 0 : Math.max(0, 1 - e.backup.hours / 72), center: e.backup.hours == null ? "–" : e.backup.hours < 48 ? `${Math.round(e.backup.hours)} h` : `${Math.round(e.backup.hours / 24)} d`, caption: e.backup.hours == null ? "No backup found." : `Nightly backup ${e.backup.state === "ok" ? "is working" : "needs a look"}. ${e.pack.days != null ? `Last move package ${e.pack.days} days ago.` : "No move package yet."}`, tone: e.backup.state === "ok" ? "good" : "warn", info: "Age of the newest nightly database backup. The dial empties over three days. The move package is the most complete backup; see Settings > Move to a new laptop." },
    { key: "feed", title: "Live feed", value: e.feed.seconds == null ? 0 : Math.max(0, 1 - e.feed.seconds / 3600), center: e.feed.seconds == null ? "–" : e.feed.seconds < 120 ? `${Math.round(e.feed.seconds)} s` : e.feed.seconds < 7200 ? `${Math.round(e.feed.seconds / 60)} min` : `${Math.round(e.feed.seconds / 3600)} h`, caption: e.feed.connected ? "Time since the last message from TeslaMate. A sleeping car is quiet." : "Not connected to TeslaMate's feed.", tone: e.feed.connected ? "good" : "warn", info: "How long since the dashboard last heard from TeslaMate over MQTT. A car that is asleep sends nothing, so a long quiet is normal at night." },
  ];
}

const when = (iso: Date | string) => new Date(iso).toLocaleString("en-CA", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "UTC" });

export function EngineRoomView({ e, nights }: { e: EngineRoom; nights: (Omit<NightRow, "started_at"> & { started_at: string })[] }) {
  const g = gauges(e);
  return (
    <div className="grid gap-6">
      {e.host.s == null ? (
        <Card title="The laptop's own readings are not coming in yet">
          <p className="t-subhead text-text-2">Disk, power and memory live outside the dashboard&apos;s container, so a small script writes them to a file the dashboard can read. Run it once to see the gauges, or schedule it yourself (it changes no setting):</p>
        </Card>
      ) : e.host.stale ? (
        <Card title="The laptop's readings are old"><p className="t-subhead text-text-2">host-status.ps1 last ran {Math.round(e.host.ageMin ?? 0)} minutes ago. The gauges show that moment. Schedule it every 5 minutes to keep them current.</p></Card>
      ) : null}

      <section aria-label="Gauges" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {g.map((x) => (
          <Card key={x.key} title={x.title} info={<InfoButton title={x.title}><p>{x.info}</p></InfoButton>} className="grid justify-items-center gap-2">
            <Dial value={x.value} tone={x.tone} size={132} label={`${x.title}: ${x.center}`} hidden={!!x.none} center={<span className="t-title-3 figure">{x.center}</span>} />
            <p className="t-footnote text-center text-text-2">{x.caption}</p>
          </Card>
        ))}
      </section>

      <Card title="The last 30 days" subtitle="Green where everything recorded, grey where the laptop was off or asleep" info={<InfoButton title="Watch log"><p>One bar per day, from the existing data gaps merged into outages of an hour or more. A taller green bar means more of that day was recorded.</p></InfoButton>}>
        <div className="flex items-end gap-0.5" role="img" aria-label={`Recorded share of each of the last 30 days; ${e.strip.filter((d) => d.downMin > 0).length} days had an outage`}>
          {e.strip.map((d) => (
            <span key={d.day} title={`${d.day}: ${d.downMin > 0 ? `${d.downMin} min not recorded` : "all recorded"}`} className={cn("h-12 flex-1 rounded-[3px]", d.downMin > 0 ? "bg-text-3/50" : "bg-good/70")} style={{ opacity: 0.35 + (d.upPct / 100) * 0.65 }} />
          ))}
        </div>
        <p className="t-footnote mt-2 text-text-2">{e.strip.filter((d) => d.downMin > 0).length === 0 ? "No outage in the last 30 days." : `${e.strip.filter((d) => d.downMin > 0).length} of the last 30 days had an outage of an hour or more. The reason is not recorded; Windows Update restarts are the usual one.`}</p>
      </Card>

      <Card title="The last ten night shifts" subtitle="What the laptop did while you slept" info={<InfoButton title="Night Shift"><p>About 3 a.m. each night, or at start-up if a night was missed, the dashboard prepares heavy figures ahead of time (places, weekly pattern, year ring), checks last night&apos;s backup and counts what needs you. It never runs while a drive or charge is in progress, and stops if the laptop is on battery below 30%. A page uses a prepared figure only if nothing newer exists, so it always equals the live one.</p></InfoButton>}>
        {nights.length === 0 ? (
          <p className="t-subhead text-text-2">No night shift has run yet. The first runs about 3 a.m., or soon after the dashboard starts if none has run in a day.</p>
        ) : (
          <ul className="grid gap-2 t-subhead">
            {nights.map((n) => (
              <li key={n.id} className="flex items-start justify-between gap-3">
                <span>{when(n.started_at)} · {n.status}{n.note ? ` (${n.note})` : ""}<span className="block text-text-2">{n.items.map((i) => i.label).join(", ")}</span></span>
                <span className="shrink-0 text-text-2">{n.ms == null ? "" : n.ms < 1000 ? `${n.ms} ms` : `${(n.ms / 1000).toFixed(1)} s`}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Keeping it alive" subtitle="Things only you can do on Windows. The dashboard changes none of them.">
        <div className="grid gap-1">
          {[
            ["Keep it plugged in", "A laptop on battery sleeps, throttles and eventually stops, and nothing is recorded meanwhile. Plug it in and leave it."],
            ["Stop sleep when the lid closes", "Settings > System > Power > Lid, power button and sleep: set closing the lid to Do nothing while plugged in, and screen and sleep to Never while plugged in."],
            ["Pause automatic restarts for updates", "Settings > Windows Update > Advanced options > Active hours: set a long window (for example 7 a.m. to 1 a.m.) so Windows restarts overnight rather than during the day, or pause updates for a few weeks."],
            ["Start Docker at sign-in", "Docker Desktop > Settings > General > Start Docker Desktop when you sign in to Windows. Without it nothing runs after a restart until you open Docker."],
            ["Sign in automatically (if you wish)", "Docker only runs for a signed-in user. If the laptop is in a safe place, Windows can sign in by itself after a restart; this is a security trade-off, so it is your choice."],
            ["Schedule the host status", "Run host-status.ps1 every 5 minutes so these gauges stay current: schtasks /Create /TN \"TeslaMate Host Status\" /SC MINUTE /MO 5 /TR \"powershell -ExecutionPolicy Bypass -File demo/host-status.ps1\" /F"],
          ].map(([t, d]) => (
            <Disclosure key={t} label={t}>
              <p className="t-subhead text-text-2">{d}</p>
            </Disclosure>
          ))}
        </div>
      </Card>
    </div>
  );
}
