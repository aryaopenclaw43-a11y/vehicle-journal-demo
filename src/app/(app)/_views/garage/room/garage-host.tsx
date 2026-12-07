"use client";

import { type ReactNode, useCallback } from "react";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Btn } from "@/components/kit";
import type { CarSnapshot } from "@/server/snapshot";

import { GarageRoom, type Paid } from "./room";

/**
 * Wraps the picture Garage with one button, "Step inside" (work order 9). The picture is unchanged; the 3D room replaces it only
 * while the owner is inside, and "Back to the picture" or Esc returns. Address: /?view=garage&in=1.
 */
export function GarageHost({ snapshot, paid, weather, children }: { snapshot: CarSnapshot; paid: Paid | null; weather?: "clear" | "cloud" | "rain" | "snow"; children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const inside = sp.get("in") === "1";

  const go = useCallback(
    (on: boolean) => {
        const next = new URLSearchParams(sp.toString());
      if (on) next.set("in", "1");
      else next.delete("in");
      router.replace(`${path}${next.size ? `?${next}` : ""}`, { scroll: false });
    },
    [router, path, sp],
  );

  if (inside) return <GarageRoom snapshot={snapshot} paid={paid} weather={weather} onExit={() => go(false)} />;
  return (
    <div className="grid gap-3">
      {children}
      <div>
        <Btn onClick={() => go(true)}>Step inside</Btn>
      </div>
    </div>
  );
}
