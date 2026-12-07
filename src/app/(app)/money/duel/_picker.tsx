"use client";

import { useRouter } from "next/navigation";

import { SelectMenu } from "@/components/kit";

/** Two month pickers. Choosing one reloads the page with both months in the address. */
export function DuelPicker({ months, a, b }: { months: { value: string; label: string }[]; a: string; b: string }) {
  const router = useRouter();
  return (
    <div className="grid grid-cols-2 gap-3">
      <SelectMenu label="First month" value={a} onChange={(v) => router.push(`/money/duel?a=${v}&b=${b}`)} options={months} className="w-full" />
      <SelectMenu label="Second month" value={b} onChange={(v) => router.push(`/money/duel?a=${a}&b=${v}`)} options={months} className="w-full" />
    </div>
  );
}
