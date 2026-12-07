"use client";

import { usePathname, useRouter } from "next/navigation";

import { Segmented } from "@/components/kit";
import { useIsMobile } from "@/hooks/use-mobile";

/**
 * Segments inside an area (for example Drives: "All drives" and "Uber and family"). Each segment is a route,
 * so every segment has its own address and the back button works.
 */
export function RouteSegments({ items, label }: { items: { href: string; label: string; short?: string }[]; label: string }) {
  const path = usePathname();
  const router = useRouter();
  const mobile = useIsMobile();
  const cur = items.find((i) => i.href === path)?.href ?? [...items].sort((a, b) => b.href.length - a.href.length).find((i) => i.href !== "/" && path.startsWith(`${i.href}/`))?.href ?? items[0].href;
  return <Segmented label={label} value={cur} onChange={(h) => router.push(h)} options={items.map((i) => ({ value: i.href, label: mobile && i.short ? i.short : i.label }))}
    className={items.length >= 6 ? "max-w-xl max-sm:[&_button]:break-normal max-sm:[&_button]:px-0 max-sm:[&_button]:text-xs" : "max-w-xl"} />;
}
