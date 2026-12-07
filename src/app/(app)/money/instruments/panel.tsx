"use client";

import type { ReactNode } from "react";
import { useDiscreet, useHideAmounts } from "@/lib/motion-pref";

export function InstrumentPanel({ children }: { children: ReactNode }) {
  const discreet = useDiscreet();
  const hide = useHideAmounts();
  if (discreet || hide) return <p>Money instrument figures are hidden.</p>;
  return <div className="grid min-w-0 gap-4" data-private>{children}</div>;
}
