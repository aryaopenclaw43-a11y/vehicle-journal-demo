import type { ReactNode } from "react";

import { LiveProvider } from "@/components/live/live-provider";

// A bare layout: no menu, no top bar. Just the live feed.
export default function KioskLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <LiveProvider>
      <main className="min-h-dvh bg-bg">{children}</main>
    </LiveProvider>
  );
}
