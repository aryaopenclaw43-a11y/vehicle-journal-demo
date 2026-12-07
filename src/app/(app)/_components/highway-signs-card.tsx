"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { Card } from "@/components/kit/card";
import { useDiscreet, useHideAmounts } from "@/lib/motion-pref";
import type { HighwaySign } from "@/server/money-instruments";

const words = (days: number) =>
  days < 0
    ? `${-days} ${days === -1 ? "day" : "days"} ago`
    : days === 0
      ? "today"
      : `${days} ${days === 1 ? "day" : "days"}`;

/** Highway signs (Home card, hidden at first): the next dated things as green signs. The nearer the date, the larger the sign. */
export function HighwaySignsCard() {
  const discreet = useDiscreet();
  const hide = useHideAmounts();
  const [signs, setSigns] = useState<HighwaySign[] | null | undefined>(undefined);
  useEffect(() => {
    if (discreet || hide) return;
    const controller = new AbortController();
    void fetch("/api/highway-signs", { signal: controller.signal })
      .then((r) => (r.ok ? (r.json() as Promise<HighwaySign[]>) : null))
      .catch(() => null)
      .then((v) => {
        if (!controller.signal.aborted) setSigns(v);
      });
    return () => controller.abort();
  }, [discreet, hide]);
  return (
    <Card title="Highway signs" subtitle="What is coming up on the car's account">
      {discreet || hide ? (
        <p>Dates are hidden.</p>
      ) : signs ? (
        signs.length ? (
          <ul className="grid gap-2" data-private>
            {signs.map((s) => {
              const near = Math.max(0, Math.min(1, 1 - s.days / 60));
              return (
                <li
                  key={s.id}
                  className="rounded-md border-2 border-white/80 bg-[#0b6b3a] px-3 py-2 text-white"
                  style={{ marginLeft: `${Math.round((1 - near) * 24)}px`, fontSize: `${15 + Math.round(near * 4)}px` }}
                >
                  <span className="font-semibold">{s.label}</span> <span className="tabular-nums">{words(s.days)}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p>Nothing is due in the next four months.</p>
        )
      ) : signs === null ? (
        <p>Dates are unavailable.</p>
      ) : (
        <p role="status">Reading dates…</p>
      )}
      <Link href="/money/entries" className="inline-flex min-h-11 items-center text-champagne">
        Edit renewals
      </Link>
    </Card>
  );
}
