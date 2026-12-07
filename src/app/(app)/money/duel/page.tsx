import type { Metadata } from "next";

import { EmptyState, InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { PageHeader } from "@/components/page-header";
import { getMoneyPage } from "@/server/money";

import { Cash } from "../_components/cash";
import { DuelPicker } from "./_picker";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Month duel" };

const label = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });

export default async function DuelPage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string }> }) {
  const sp = await searchParams;
  const page = await getMoneyPage().catch(() => null);
  const months = page?.months ?? [];
  if (months.length < 2) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Month duel" />
        <EmptyState>Two months are needed to compare. Come back next month.</EmptyState>
      </div>
    );
  }
  const keys = months.map((m) => m.month);
  const b = keys.includes(sp.b ?? "") ? (sp.b as string) : keys[keys.length - 1];
  const a = keys.includes(sp.a ?? "") && sp.a !== b ? (sp.a as string) : keys[keys.length - 2];
  const A = months.find((m) => m.month === a)!;
  const B = months.find((m) => m.month === b)!;
  type Row = { name: string; get: (m: typeof A) => number; money: boolean; better: "high" | "low"; unit?: string };
  const rows: Row[] = [
    { name: "Distance", get: (m) => m.km, money: false, better: "high", unit: "km" },
    { name: "Electricity paid", get: (m) => m.electricity, money: true, better: "low" },
    { name: "Gas the Civic would have cost", get: (m) => m.civicGas, money: true, better: "high" },
    { name: "Saved against gas", get: (m) => m.savedCivic, money: true, better: "high" },
    { name: "Uber earnings", get: (m) => m.uber, money: true, better: "high" },
  ];
  const cell = (r: Row, m: typeof A, win: boolean) => (
    <span className={win ? "font-semibold text-champagne" : ""}>
      {r.money ? <Cash v={r.get(m)} cents={false} /> : `${Math.round(r.get(m)).toLocaleString("en-CA")} ${r.unit ?? ""}`}
      {win && <span className="sr-only"> (better)</span>}
      {win && <span aria-hidden> ●</span>}
    </span>
  );
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Month duel"
        info={
          <InfoButton title="Month duel">
            <p>Two months side by side from the Money page&apos;s own monthly figures. The better figure in each row is marked with a dot: more distance, saved and earned is better, less electricity is better. A short month, or one with data gaps, will naturally look smaller.</p>
          </InfoButton>
        }
      />
      <DuelPicker months={keys.map((k) => ({ value: k, label: label(k) }))} a={a} b={b} />
      <Card>
        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-6 gap-y-3 t-subhead">
          <span />
          <span className="font-semibold">{label(a)}</span>
          <span className="font-semibold">{label(b)}</span>
          {rows.map((r) => {
            const va = r.get(A);
            const vb = r.get(B);
            const aWin = r.better === "high" ? va > vb : va < vb;
            const bWin = r.better === "high" ? vb > va : vb < va;
            return (
              <div key={r.name} className="contents">
                <span className="text-text-2">{r.name}</span>
                {cell(r, A, aWin)}
                {cell(r, B, bWin)}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

