import type { Metadata } from "next";

import { Download } from "lucide-react";

import { InfoButton } from "@/components/kit";
import { Btn } from "@/components/kit/button";
import { List, Row } from "@/components/kit/list";
import { PageHeader } from "@/components/page-header";
import { km, money } from "@/lib/format";
import { monthName } from "@/server/charging";
import { today } from "@/server/journal-data";
import { getMonthReport } from "@/server/money-extra";

import { DestinationHeading } from "../../_components/destination-heading";
import { MonthPick } from "./_month-pick";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Monthly report" };

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ month?: string; tool?: string }> }) {
  const sp = await searchParams;
  const now = today().slice(0, 7);
  const month = sp.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) ? sp.month : now;
  const r = await getMonthReport(month);
  // The last 18 months, newest first.
  const months = Array.from({ length: 18 }, (_, i) => {
    const d = new Date(Date.UTC(Number(now.slice(0, 4)), Number(now.slice(5)) - 1 - i, 15));
    const m = d.toISOString().slice(0, 7);
    return { value: m, label: monthName(m) };
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Monthly report"
        info={
          <InfoButton title="Monthly report">
            <p>One page for a month: km, earnings, charging, expenses, loan progress and what you saved against the gas car. Save it as a PDF to keep or share.</p>
          </InfoButton>
        }
      />
      <section aria-labelledby="report-export" className="grid gap-2 rounded-[18px] border bg-surface-1 p-4">
        <h2 className="t-headline"><DestinationHeading id="report-export" label="Export monthly report" focus={sp.tool === "export"} /></h2>
        <p className="text-sm text-text-2">PDF for {monthName(month)}. Includes monthly earnings, charging costs, expenses and loan figures.</p>
        <div className="flex flex-wrap items-center gap-2">
          <MonthPick months={months} value={month} />
          <Btn variant="primary" asChild>
            <a href={`/api/report/${month}`}><Download aria-hidden />Save as PDF</a>
          </Btn>
        </div>
      </section>
      <List heading={monthName(month)}>
        <Row label="Km driven" value={`${km(r.km)} km`} />
        <Row label="Uber earnings (with tips)" value={money(r.earned, true)} />
        <Row label="Charging at home (landlord bill)" value={money(r.chargingBill, true)} />
        <Row label="Charging away from home" value={money(r.awayCost, true)} />
        <Row label="Expenses" value={money(r.expenses, true)} />
        <Row label="Loan paid to the end of the month" value={money(r.loanPaid, true)} sub={`Still owed ${money(r.loanBalance, true)}`} />
        <Row label={<span className="font-semibold">{`Saved against a ${r.carName}`}</span>} value={<span className="font-semibold text-foreground">{money(r.gasSaved, true)}</span>} />
      </List>
    </div>
  );
}
