"use client";

import { useState } from "react";

import Link from "next/link";

import { CircleAlert, Info } from "lucide-react";

import { Btn } from "@/components/kit/button";
import { Card } from "@/components/kit/card";
import { IconTile } from "@/components/kit/list";
import { Sheet } from "@/components/kit/sheet";
import { RULE_CONDITIONS } from "@/lib/house-rules";
import type { Alert } from "@/server/alerts";
import { useHouseRuleAttention } from "./house-rules";

/** One short line per alert. When all four tires read the same, say so once; otherwise list only the low ones. */
function shortLine(a: Alert) {
  if (a.id !== "tires") return a.title;
  const reads = [...a.detail.matchAll(/(Front left|Front right|Rear left|Rear right) (\d+) psi/g)].map((m) => ({ name: m[1], psi: m[2] }));
  const target = a.detail.match(/Recommended is (\d+) psi/)?.[1] ?? "42";
  if (reads.length === 4 && reads.every((r) => r.psi === reads[0].psi)) return `All four tires ${reads[0].psi} psi, should be ${target}`;
  if (!reads.length) return a.title;
  return `${reads.map((r) => `${r.name} ${r.psi} psi`).join(", ")}, should be ${target}`;
}

/**
 * Attention card: each alert is one row (icon tile, one short line, chevron). Tapping opens the details or goes to
 * the page that fixes it. With no alerts the card is replaced by one quiet line.
 */
export function AlertsStrip({ alerts: recorded }: { alerts: Alert[] }) {
  const [open, setOpen] = useState<Alert | null>(null);
  const rules = useHouseRuleAttention();
  const alerts: Alert[] = [...recorded, ...rules.map((rule) => ({
    id: `house-rule-${rule.id}`, level: "info" as const, title: RULE_CONDITIONS[rule.condition],
    detail: "This condition matched a saved House rule.", href: "/settings/house-rules",
  }))];
  if (!alerts.length) return <p className="t-subhead px-1 text-text-2">Nothing needs attention</p>;
  return (
    <>
      {/* G5 (19): a quiet HUD stack. A severity bar on the left, one line of reason, one action; each item slides in once. */}
      <Card title={`Needs attention (${alerts.length})`} className="p-0 md:p-0 [&>header]:px-4 [&>header]:pt-4 md:[&>header]:px-5 md:[&>header]:pt-5 [&>header]:mb-1">
        <ul className="grid gap-1.5 p-2 pt-1">
          {alerts.map((a, i) => {
            const warn = a.level === "warn";
            const inner = (
              <>
                <span aria-hidden="true" className={`hud-bar absolute inset-y-2 left-0 w-1 rounded-full ${warn ? "bg-warn" : "bg-info"}`} />
                <span className="min-w-0 flex-1 pl-3">
                  <span className="t-caption block tracking-wide text-text-3 uppercase">{warn ? "Attention" : "For your information"}</span>
                  <span className="t-subhead block whitespace-normal">{shortLine(a)}</span>
                </span>
                <span className={`t-footnote shrink-0 rounded-full border px-3 py-1 font-semibold ${warn ? "border-warn/50 text-warn" : "border-info/50 text-info"}`}>{a.href?.startsWith("/") ? "Open" : "Details"}</span>
              </>
            );
            const cls = "hud-in press relative flex min-h-14 w-full items-center gap-2 rounded-[14px] bg-surface-2/60 py-1.5 pr-3 text-left hover:bg-surface-2";
            const style = { animationDelay: `${i * 70}ms` };
            return (
              <li key={a.id}>
                {a.href?.startsWith("/") ? (
                  <Link href={a.href} className={cls} style={style}>
                    {inner}
                  </Link>
                ) : (
                  <button type="button" onClick={() => setOpen(a)} className={cls} style={style}>
                    {inner}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)} title={open?.title ?? ""}>
        {open && (
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <IconTile icon={open.level === "warn" ? CircleAlert : Info} tone={open.level === "warn" ? "warn" : "info"} />
              <p className="t-body text-text-2">{open.detail}</p>
            </div>
            {open.href && !open.href.startsWith("/") && (
              <Btn variant="primary" asChild>
                <a href={open.href} target="_blank" rel="noreferrer">
                  Open TeslaMate
                </a>
              </Btn>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
