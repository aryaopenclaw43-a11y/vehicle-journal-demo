"use client";

import { useHideAmounts } from "@/lib/motion-pref";

export function EarnerAmount({ value, count }: { value: string; count: number }) {
  const hide = useHideAmounts();
  return <p>{hide ? "Amount hidden" : `${value} an hour (estimate)`} · {count} shifts</p>;
}
