"use client";

import { useState } from "react";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { Car, Palette, Images as MediaIcon, Search, Navigation } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/cn";
import { useDockOn } from "@/lib/dock-pref";

import { currentDestination, destinationsById } from "./destinations";
import { DOCK_GROUPS, type DockGroup } from "./dock-groups";

const ICON: Record<DockGroup["id"], LucideIcon> = { car: Car, media: MediaIcon, autonomy: Navigation, themes: Palette };
const button = "press grid size-11 place-items-center rounded-xl text-text-2 hover:bg-surface-3 data-[state=open]:bg-surface-3 data-[state=open]:text-champagne";

/**
 * Right-edge dock (desktop): Car, Photos and clips, Autonomy and Themes each open a short list of pages,
 * so the scattered views, media and settings are one or two clicks away from any page. Find opens the command bar.
 */
export function QuickDock({ homeView }: { homeView: string }) {
  const on = useDockOn();
  const path = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState<DockGroup["id"] | null>(null);
  if (!on) return null;
  const here = currentDestination(path, params, homeView)?.id;
  return (
    <nav aria-label="Quick dock" className="cockpit-glass fixed right-2 bottom-4 z-30 hidden w-[52px] flex-col items-center gap-1 rounded-2xl border p-1 lg:flex">
      {DOCK_GROUPS.map((group) => {
        const Icon = ICON[group.id];
        return (
          <Popover key={group.id} open={open === group.id} onOpenChange={(v) => setOpen(v ? group.id : null)}>
            <PopoverTrigger asChild>
              <button type="button" aria-label={group.label} title={group.label} className={button}>
                <Icon className="size-[22px]" strokeWidth={1.75} aria-hidden />
              </button>
            </PopoverTrigger>
            <PopoverContent side="left" align="end" sideOffset={10} className="w-64 gap-0 p-2">
              <p className="t-footnote px-2 pb-1 text-text-2">{group.label}</p>
              <ul className="grid">
                {group.hrefs.map((href) => {
                  const d = destinationsById.get(href);
                  if (!d) return null;
                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        onClick={() => setOpen(null)}
                        aria-current={here === href ? "page" : undefined}
                        className={cn("press flex min-h-11 items-center rounded-lg px-2 text-sm hover:bg-surface-2", here === href && "text-champagne")}
                      >
                        {d.title}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </PopoverContent>
          </Popover>
        );
      })}
      <button
        type="button"
        aria-label="Find anything"
        title="Find anything (Ctrl+K)"
        onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }))}
        className={button}
      >
        <Search className="size-[22px]" strokeWidth={1.75} aria-hidden />
      </button>
    </nav>
  );
}
