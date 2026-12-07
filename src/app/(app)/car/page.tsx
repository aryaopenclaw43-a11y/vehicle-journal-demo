import type { Metadata } from "next";

import Link from "next/link";

import { ChevronRight } from "lucide-react";

import { Disclosure } from "@/components/kit";
import { CarLightFilm } from "@/components/views/car-light-film";
import { XrayWithHealth } from "@/components/xray/health-scrubber";
import { getOdometer, getService } from "@/server/home";
import { getBattery } from "@/server/battery";
import { read } from "@/server/db";
import { getSettings } from "@/server/journal-data";
import { carId } from "@/server/live";

import { carPages } from "../_components/nav";
import { GrafanaLink } from "./_grafana-link";

export const metadata: Metadata = { title: "Car care" };
export const dynamic = "force-dynamic";

// The car in x-ray on top; every page that used to be a card on this hub is still one tap away in the list below.
export default async function CarHub({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const sp = await searchParams;
  const [p] = await read<{ battery_level: number | null; rated_battery_range_km: number | null }>(
    "select battery_level, rated_battery_range_km from positions where car_id = $1 order by date desc limit 1",
    [carId],
  ).catch(() => []);
  const settings = await getSettings().catch(() => ({}) as Awaited<ReturnType<typeof getSettings>>);
  // Monthly health for the time-lapse: each month is the average of the last three readings up to its end, the Battery page's own rule.
  const months = await getBattery()
    .then((b) => {
      const pts = [...b.points].sort((a, c) => a.day.localeCompare(c.day));
      return [...new Set(pts.map((x) => x.day.slice(0, 7)))].map((month) => {
        const upTo = pts.filter((x) => x.day.slice(0, 7) <= month).slice(-3);
        return { month, health: upTo.reduce((t, x) => t + x.health, 0) / upTo.length };
      });
    })
    .catch(() => []);
  const service = await getService(await getOdometer().catch(() => null)).catch(() => []);
  const next = service.reduce<(typeof service)[number] | undefined>((lead, row) => !lead || row.used > lead.used ? row : lead, undefined);
  const carName = typeof settings.car_name === "string" ? settings.car_name : "Model 3 Premium";
  return (
    <div className="flex flex-col gap-6">
      <h1 className="t-large-title">Car care</h1>
      <Link href="/car/service" className="press rounded-2xl border bg-surface-1 p-5">
        <h2 className="t-title-2">Next service</h2>
        <p className="mt-2 font-semibold">{next?.label ?? "Service reminders"}</p>
        <p className="mt-1 text-text-2">{next?.dueText ?? "Open the service timeline to check your records."}</p>
      </Link>
      <ul className="grid gap-2 sm:grid-cols-2">
        {carPages.map((c) => (
          <li key={c.url}>
            <Link href={c.url} className="press flex min-h-14 items-center gap-3 rounded-[16px] border bg-surface-1 px-4 py-2 hover:bg-surface-2">
              <c.icon aria-hidden="true" className="size-5 shrink-0 text-champagne" strokeWidth={1.75} />
              <span className="min-w-0 flex-1">
                <span className="t-subhead block font-semibold">{c.title}</span>
                <span className="t-footnote block truncate text-text-2">{c.blurb}</span>
              </span>
              <ChevronRight aria-hidden="true" className="size-[18px] shrink-0 text-text-3" strokeWidth={1.75} />
            </Link>
          </li>
        ))}
        <li><Link href="/car/lab" className="flex min-h-14 items-center gap-3 rounded-[16px] border bg-surface-1 px-4 py-2 hover:bg-surface-2">
          <span className="min-w-0 flex-1"><strong className="block">Chart Lab</strong><span className="t-footnote text-text-2">Compare recorded measures and read the exact values.</span></span>
          <ChevronRight aria-hidden className="size-[18px] shrink-0 text-text-3" />
        </Link></li>
      </ul>
      <XrayWithHealth
        months={months}
        preview={sp.preview}
        climateKw={typeof settings.warming_kw === "number" ? settings.warming_kw : 3}
        fallback={{ battery: p?.battery_level ?? null, range: p?.rated_battery_range_km ?? null }}
        tireLowBar={typeof settings.tpms_low_bar === "number" ? settings.tpms_low_bar : 2.6}
        carName={carName}
      />
      <Disclosure label="The car’s lights">
        <div className="grid gap-4 md:grid-cols-2">
          <CarLightFilm rear />
          <CarLightFilm rear={false} />
        </div>
      </Disclosure>
      <GrafanaLink />
      <p className="t-footnote text-text-2">
        The laptop that runs all this: <Link href="/settings/engine-room" className="text-champagne">Engine Room</Link>
      </p>
    </div>
  );
}
