"use client";

import { useRouter } from "next/navigation";

import { SelectMenu } from "@/components/kit";

export function MonthPick({ months, value }: { months: { value: string; label: string }[]; value: string }) {
  const router = useRouter();
  return <SelectMenu label="Month" value={value} onChange={(m) => router.push(`/money/report?month=${m}`)} options={months} align="end" />;
}
