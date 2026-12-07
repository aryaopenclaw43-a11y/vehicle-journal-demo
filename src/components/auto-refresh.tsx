"use client";

import { useEffect } from "react";

import { useRouter } from "next/navigation";

/** Re-runs the page's server calculations every few minutes while it's open and visible. */
export function AutoRefresh({ minutes = 5 }: { minutes?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, minutes * 60_000);
    return () => window.clearInterval(t);
  }, [router, minutes]);
  return null;
}
