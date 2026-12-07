import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ColumnChart } from "@/components/charts/column-chart";
import { InfoButton, SplitBar } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { Btn } from "@/components/kit/button";
import { PageHeader } from "@/components/page-header";
import { RouteSegments } from "@/components/route-segments";
import { money } from "@/lib/format";
import { isEntryKind } from "@/lib/entry-confidence";
import { ledgerWeek } from "@/lib/ledger";
import { getAllDrives, localDay } from "@/server/drive-data";
import { getLedger } from "@/server/entries";
import { getCharges, today } from "@/server/journal-data";
import { CATEGORY_LABELS, getExpenseBreakdown, getRenewals } from "@/server/money-extra";
import { closedWeeks } from "@/server/week-closures";

import { MONEY_SEGMENTS } from "../_segments";
import { Ledger } from "../_components/ledger";
import { BudgetsCard, RenewalsCard } from "../_components/entries-extras";
import { monthSlots } from "@/lib/bookmark-flags";
import { slotFlags } from "@/server/bookmark-flags";
import { getExpected } from "@/server/expected-entries";
import { previousByMonth } from "@/lib/ghost-month";
import { ghostPeriodOn } from "@/server/ghost";
import { AddHomeEnergy } from "../../charging/_components/forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ledger" };

const TONES = ["accent", "info", "good", "family", "warn", "muted"] as const;
const shortMonth = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", timeZone: "UTC" });

export default async function EntriesPage({ searchParams }: { searchParams: Promise<{ kind?: string; add?: string }> }) {
  const [{ kind, add }, jar] = await Promise.all([searchParams, cookies()]);
  if (jar.get("demo")?.value === "1") {
    return <div className="grid gap-4"><PageHeader title="Ledger" /><RouteSegments label="Money view" items={MONEY_SEGMENTS} /><Card>Ledger entries and exports are hidden in Demo.</Card></div>;
  }
  const initialKind = isEntryKind(kind) ? kind : undefined;
  const [ledger, ex, renewals, coverDays, closures] = await Promise.all([
    getLedger(), getExpenseBreakdown(), getRenewals(),
    Promise.all([getAllDrives(), getCharges()]).then(([drives, charges]) => {
      const covers = new Map<string, string>();
      for (const day of [...drives.map((drive) => localDay(drive.start)), ...charges.map((charge) => charge.day)]) {
        const week = ledgerWeek(day);
        if (day > (covers.get(week) ?? "")) covers.set(week, day);
      }
      return Object.fromEntries(covers);
    }).catch(() => ({})), closedWeeks().catch(() => []),
  ]);
  const expected = await getExpected().catch(() => null);
  const expenseFlags = await slotFlags(monthSlots(ex.months.map((m) => m.month)));
  const ghost = await ghostPeriodOn();
  const expenseBefore = previousByMonth(ex.months.map((m) => m.month), ex.months.map((m) => Math.round(m.total)));
  const now = today();
  const dayDiff = (d: string) => Math.round((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${now}T12:00:00Z`)) / 86_400_000);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Ledger" actions={<Btn asChild><a href={`/api/accountant?year=${now.slice(0, 4)}`}>Accountant pack</a></Btn>} />
      <RouteSegments label="Money view" items={MONEY_SEGMENTS} />
      {expected && expected.items.length > 0 && (
        <Card title="Missing" subtitle={`Expected, not entered ${expected.rules.grace} ${expected.rules.grace === 1 ? "day" : "days"} after the date`}>
          <ul id="missing" className="grid gap-2" data-private>
            {expected.items.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-separator pb-2 last:border-b-0 last:pb-0">
                <div className="min-w-0"><p className="t-body">{m.label}</p><p className="t-footnote text-text-2">{m.detail}</p></div>
                {m.kind === "uber" ? <Btn asChild><a href={m.href}>Add</a></Btn> :
                  <AddHomeEnergy defaultFrom={m.from} defaultTo={m.to} ariaLabel={`Add ${m.label}`} />}
              </li>
            ))}
          </ul>
          <p className="t-footnote mt-3 text-text-2">Change what is expected in <a className="text-champagne underline" href="/settings/expected">Settings</a>.</p>
        </Card>
      )}
      <Ledger key={`${initialKind ?? "all"}:${add === "earnings"}`} {...ledger} today={now} initialKind={initialKind} addEarnings={add === "earnings"} coverDays={coverDays} closedWeeks={closures.map(({ week }) => week)} />

      {ex.byCategory.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <Card
            title="Expenses by category"
            info={
              <InfoButton title="Expenses by category">
                <p>All expenses so far, split by the category you gave each one.</p>
              </InfoButton>
            }
          >
            <SplitBar parts={ex.byCategory.map((c, i) => ({ label: `${CATEGORY_LABELS[c.category] ?? c.category} ${money(c.total, false)}`, value: c.total, tone: TONES[i % TONES.length] }))} />
          </Card>
          <Card title="Expenses by month">
            <ColumnChart label="Expenses by month" unit="$" decimals={0} series={[{ name: "Expenses", color: "var(--accent)" }]} categories={ex.months.map((m, i) => ({ label: shortMonth(m.month), flag: expenseFlags[i], previous: ghost ? expenseBefore[i] : undefined, values: [Math.round(m.total)] }))} ghostLabel={ghost ? "Previous month" : undefined} />
          </Card>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <BudgetsCard rows={ex.budgets} />
        <RenewalsCard rows={renewals.map((r) => ({ ...r, left: dayDiff(r.due_on) }))} today={now} />
      </div>
    </div>
  );
}
