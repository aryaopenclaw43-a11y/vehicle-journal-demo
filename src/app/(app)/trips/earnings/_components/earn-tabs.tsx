"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";

import { RouteSegments } from "@/components/route-segments";
import { Segmented } from "@/components/kit";

export const EARN_SEGMENTS = [
  { href: "/trips/earnings", label: "Summary" },
  { href: "/trips/earnings/hours", label: "Best hours", short: "Hours" },
  { href: "/trips/earnings/wage", label: "True wage", short: "Wage" },
  { href: "/trips/earnings/weather", label: "Weather" },
];

/** The four views of Earnings: the summary and the three insight pages. */
export function EarnTabs() {
  return <div className="grid gap-2">
    <RouteSegments label="Earnings view" items={EARN_SEGMENTS} />
    <nav className="flex flex-wrap gap-x-4" aria-label="Earnings maps">
      <Link className="inline-flex min-h-11 items-center text-champagne" href="/trips/earnings/areas">Pickups</Link>
      <Link className="inline-flex min-h-11 items-center text-champagne" href="/trips/earnings/areas?view=waiting">Waiting</Link>
      <Link className="inline-flex min-h-11 items-center text-champagne" href="/trips/earnings/areas?view=zones">Zones</Link>
      <Link className="inline-flex min-h-11 items-center text-champagne" href="/trips/earnings/game-plan">Game plan</Link>
    </nav>
  </div>;
}

export function WagePeriod({ value }: { value: "week" | "month" | "year" }) {
  const router = useRouter();
  return (
    <Segmented
      label="Period"
      value={value}
      onChange={(v) => router.push(`/trips/earnings/wage?p=${v}`, { scroll: false })}
      options={[
        { value: "week", label: "Week" },
        { value: "month", label: "Month" },
        { value: "year", label: "Year" },
      ]}
      className="w-60"
    />
  );
}
