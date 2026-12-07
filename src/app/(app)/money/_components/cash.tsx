"use client";

import { money } from "@/lib/format";
import { useHideAmounts, usePrivacy } from "@/lib/motion-pref";

/** A dollar figure that hides with Hide amounts and privacy mode. */
export function Cash({ v, cents = true }: { v: number; cents?: boolean }) {
  const hide = useHideAmounts();
  const privacy = usePrivacy();
  return <>{hide || privacy ? "$•••" : money(v, cents)}</>;
}
