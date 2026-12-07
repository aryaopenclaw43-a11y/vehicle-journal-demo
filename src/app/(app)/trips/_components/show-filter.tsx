"use client";

import { useRouter } from "next/navigation";

import { Segmented } from "@/components/kit";

export function ShowFilter({ options, value }: { options: { value: string; label: string }[]; value: string }) {
  const router = useRouter();
  return <Segmented label="Which sessions" value={value} onChange={(v) => router.push(`/trips?show=${v}`, { scroll: false })} options={options} className="max-w-xl" />;
}
