import type { Metadata } from "next";

import { Download } from "lucide-react";

import { InfoButton } from "@/components/kit";
import { Btn } from "@/components/kit/button";
import { Card } from "@/components/kit/card";
import { List, Row } from "@/components/kit/list";
import { PageHeader } from "@/components/page-header";
import { km, money } from "@/lib/format";
import { getTaxSummary } from "@/server/uber";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tax summary" };

const CAT: Record<string, string> = { winter_tires: "Winter tires", accessories: "Accessories", tint: "Window tint", maintenance: "Maintenance", other: "Other", tires: "Tires", washes: "Washes", parking: "Parking", repairs: "Repairs", insurance: "Insurance" };

export default async function TaxPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const sp = await searchParams;
  const y = Number(sp.year);
  const year = Number.isInteger(y) && y >= 2020 && y <= 2100 ? y : new Date().getFullYear();
  const t = await getTaxSummary(year);
  const expTotal = t.expenses.reduce((s, e) => s + e.total, 0);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Tax summary ${year}`}
        info={
          <InfoButton title="Tax summary">
            <p>A summary to hand to an accountant. It is not tax advice. Business km are the km of drives tagged Uber; the share is business km over all km driven in the year.</p>
            <p>Rideshare drivers must register for GST. Confirm what you can deduct with an accountant.</p>
          </InfoButton>
        }
      />
      <List>
        <Row label="Total km driven" value={`${km(t.totalKm)} km`} />
        <Row label="Business km (tagged Uber)" value={`${km(t.businessKm)} km`} />
        <Row label="Business share" value={`${(t.share * 100).toFixed(1)}%`} sub={`${km(t.businessKm)} ÷ ${km(t.totalKm)}`} />
        <Row label="Uber earnings" value={money(t.earned, true)} />
        <Row label="Tips" value={money(t.tips, true)} />
        <Row label={<span className="font-semibold">Earnings with tips</span>} value={<span className="font-semibold text-foreground">{money(t.earned + t.tips, true)}</span>} />
      </List>
      <List heading="Expenses by category" footer="From the Entries page. Charging and the car payment are not included here.">
        {t.expenses.length ? t.expenses.map((e) => <Row key={e.category} label={CAT[e.category] ?? e.category} value={money(e.total, true)} />) : <Row label="No expenses entered for this year" />}
        {t.expenses.length > 0 && <Row label={<span className="font-semibold">Total</span>} value={<span className="font-semibold text-foreground">{money(expTotal, true)}</span>} />}
      </List>
      <Card title="Accountant pack" subtitle={`One ZIP for ${year}`}>
        <p className="t-subhead text-text-2">The mileage logbook, earnings by month, expenses by category, the home-charging cost for Uber km, this summary as a PDF, your receipt photos in dated folders, and a one-page cover sheet. This is a record for your accountant, not tax advice.</p>
        <div className="mt-3">
          <Btn variant="primary" asChild>
            <a href={`/api/accountant?year=${year}`}>
              <Download aria-hidden />
              Download the pack (ZIP)
            </a>
          </Btn>
        </div>
      </Card>
      <Card title="Mileage log for this year">
        <div className="flex flex-wrap gap-2">
          <Btn variant="primary" asChild>
            <a href={`/api/logbook?from=${t.from}&to=${t.to}&format=pdf`}>
              <Download aria-hidden />
              PDF
            </a>
          </Btn>
          <Btn asChild>
            <a href={`/api/logbook?from=${t.from}&to=${t.to}&format=csv`}>
              <Download aria-hidden />
              CSV
            </a>
          </Btn>
        </div>
      </Card>
    </div>
  );
}
