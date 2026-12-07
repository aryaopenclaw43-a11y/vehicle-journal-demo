"use client";

import { useRouter } from "next/navigation";

import { Segmented } from "@/components/kit";

export function PeriodTabs({ value }: { value: "week" | "month" | "year" }) {
  const router = useRouter();
  return (
    <Segmented
      label="Period"
      value={value}
      onChange={(v) => router.push(`/trips/earnings?p=${v}`, { scroll: false })}
      options={[
        { value: "week", label: "Week" },
        { value: "month", label: "Month" },
        { value: "year", label: "Year" },
      ]}
      className="w-60"
    />
  );
}
