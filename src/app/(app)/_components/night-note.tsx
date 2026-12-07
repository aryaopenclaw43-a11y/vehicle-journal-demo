"use client";

import Link from "next/link";

import { Card } from "@/components/kit";

/** The morning note: what the laptop did while you slept. Hidden by noon. */
export function NightNote({ at, items }: { at: string; items: { label: string; href: string }[] }) {
  return (
    <Card title={`Night shift, ${at}`} className="grid gap-1">
      <p className="t-subhead">
        {items.map((i, n) => (
          <span key={i.label}>
            {n > 0 ? (n === items.length - 1 ? ", and " : ", ") : "Overnight the laptop "}
            <Link href={i.href} className="text-champagne underline-offset-2 hover:underline">{i.label}</Link>
          </span>
        ))}
        .
      </p>
    </Card>
  );
}
