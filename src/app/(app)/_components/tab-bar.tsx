"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { CarFront, Route } from "lucide-react";

import { cn } from "@/lib/cn";
import { BrowseButton } from "./app-sidebar";
import { currentDestination, todayDestination, TodayIcon } from "./destinations";

export function TabBar({ untagged, alerts, homeView }: { untagged: number; alerts: number; homeView: string }) {
  const path = usePathname();
  const current = currentDestination(path, useSearchParams(), homeView);
  const tabs = [
    { href: todayDestination.href, label: "Today", Icon: TodayIcon, dot: alerts > 0 },
    { href: "/drives", label: "Drives", Icon: Route, dot: untagged > 0 },
    { href: "/car", label: "Car care", Icon: CarFront },
  ];
  return <nav aria-label="Quick navigation" className="cockpit-glass fixed inset-x-3 z-40 mx-auto flex max-w-md items-stretch rounded-full border p-1 md:hidden"
    style={{ bottom: "calc(12px + env(safe-area-inset-bottom))" }}>
    {tabs.map(({ href, label, Icon, dot }) => {
      const active = current?.id === href;
      return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cn(
        "press relative flex min-h-14 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-full",
        active ? "bg-champagne/14 text-champagne" : "text-text-2",
      )}>
        <span className="relative">
          <Icon className="size-[22px]" strokeWidth={1.75} aria-hidden />
          {dot && <span role="img" aria-label="Needs attention" className="absolute -top-0.5 -right-1 size-2 rounded-full bg-warn" />}
        </span>
        <span className="t-caption">{label}</span>
      </Link>;
    })}
    <BrowseButton compact />
  </nav>;
}
