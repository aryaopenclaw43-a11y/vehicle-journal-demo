"use client";

import { useDiscreet, useHideAmounts } from "@/lib/motion-pref";
import { money } from "@/lib/format";

export function TripEstimate({ amount, shifts }: { amount: number; shifts: number }) {
  const discreet = useDiscreet();
  const hide = useHideAmounts();
  if (discreet || hide || shifts < 3) return null;
  return <p className="text-sm text-text-2" data-private>≈ {money(amount, true)} (estimate) · {shifts} shifts</p>;
}
