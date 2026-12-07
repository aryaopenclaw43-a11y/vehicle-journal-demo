"use client";

import Link from "next/link";

import { Armchair, BatteryCharging, Box, Images, Navigation, Warehouse } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useDockOn } from "@/lib/dock-pref";

import { destinationsById } from "./destinations";

/**
 * Icon shortcuts for the Today car picture: the car's own pages, one tap away. On a phone they form a strip under the picture; on a wider screen they sit on its edge.
 * The picture is a theme backdrop, so the icons are a fixed row at its edge rather than pins on car parts that would move with the crop.
 * Shown together with the Quick dock; the Touches switch turns both off.
 */
export const CAR_SHORTCUTS: { href: string; icon: LucideIcon }[] = [
  { href: "/?view=garage", icon: Warehouse },
  { href: "/?view=cabin", icon: Armchair },
  { href: "/?view=anatomy", icon: Box },
  { href: "/gallery", icon: Images },
  { href: "/money/insights?panel=fsd#fsd-ownership", icon: Navigation },
  { href: "/charging", icon: BatteryCharging },
];

export function CarShortcuts() {
  const on = useDockOn();
  if (!on) return null;
  return (
    <nav aria-label="Car shortcuts" className="z-10 flex justify-around gap-1 border-t p-1 md:absolute md:right-2 md:bottom-2 md:justify-start md:rounded-2xl md:border md:bg-surface-1/80 md:backdrop-blur-sm">
      {CAR_SHORTCUTS.map(({ href, icon: Icon }) => {
        const title = destinationsById.get(href)?.title;
        if (!title) return null;
        return (
          <Link key={href} href={href} aria-label={title} title={title} className="press grid size-11 place-items-center rounded-xl text-text-2 hover:bg-surface-3 hover:text-champagne">
            <Icon className="size-[22px]" strokeWidth={1.75} aria-hidden />
          </Link>
        );
      })}
    </nav>
  );
}
