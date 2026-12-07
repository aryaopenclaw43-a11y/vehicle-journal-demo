"use client";

import type { ReactNode } from "react";
import { useDiscreet } from "@/lib/motion-pref";

export function DiscreetPanel({ children }: { children: ReactNode }) {
  const discreet = useDiscreet();
  if (discreet) return <p className="text-text-2">This information is hidden in Privacy and Demo.</p>;
  return <div data-private className="grid min-w-0 gap-4">{children}</div>;
}
