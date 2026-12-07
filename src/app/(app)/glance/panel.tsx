"use client";

import Link from "next/link";

import { useFeed } from "@/components/live/feed-status";
import { useLive } from "@/components/live/live-provider";
import { SecurityCamOverlay, useSecurityCam } from "@/components/views/security-cam";
import { num } from "@/lib/car";
import type { getGlance } from "@/server/car-glance";

const clock = new Intl.DateTimeFormat("en-CA", {
  weekday: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
});

export function GlancePanel({ saved }: { saved: Awaited<ReturnType<typeof getGlance>> }) {
  const { snap, mode } = useLive();
  const feed = useFeed();
  const securityCam = useSecurityCam();
  const current = snap?.connected && (mode === "live" || mode === "polling") ? snap.values : null;
  const state = current?.state?.value ?? saved.state;
  const plugged = current?.plugged_in ? current.plugged_in.value === "true" : saved.pluggedIn;
  const liveBattery = num(current?.battery_level?.value);
  const battery = liveBattery ?? saved.batteryPercent;
  const range = num(current?.rated_battery_range_km?.value) ?? saved.rangeKm;
  const at = current?.battery_level?.at ?? saved.updatedAt;
  const when = at && Number.isFinite(Date.parse(at)) ? clock.format(new Date(at)) : null;
  const source = feed.kind === "live" && (liveBattery !== null || saved.source === "live") ? "Live" : "Saved value";
  const status = state === "charging" ? "Charging."
    : state === "asleep" ? "Asleep."
    : state === "driving" ? "Driving."
    : plugged ? "Plugged in."
    : state === "parked" || state === "online" ? "Parked." : "Status unavailable.";

  return (
    <div className="mx-auto grid max-w-sm justify-items-center gap-2 py-8 text-center">
      <h1 className="sr-only">Glance</h1>
      {securityCam && (
        <figure className="relative mb-2 w-full overflow-hidden rounded-xl border" data-security-cam-frame>
          {/* biome-ignore lint/performance/noImgElement: approved same-origin Today artwork */}
          <img src="/views/home-themes/car-world.webp" width={800} height={360} alt="" className="aspect-[20/9] w-full object-cover" />
          <SecurityCamOverlay />
        </figure>
      )}
      <p className="figure font-serif text-[clamp(4rem,17vw,6rem)] leading-none">{battery == null ? "–" : `${Math.round(battery)}%`}</p>
      <p className="t-title-2">{range == null ? "range unknown" : `${Math.round(range)} km`}</p>
      <p className="t-title-3 text-text-2">{status}</p>
      <p className="t-subhead text-text-2">{source}{when ? `, ${when}` : ""}</p>
      <Link href="/?view=today" className="mt-3 inline-flex min-h-11 items-center text-champagne">Back to Today</Link>
    </div>
  );
}
