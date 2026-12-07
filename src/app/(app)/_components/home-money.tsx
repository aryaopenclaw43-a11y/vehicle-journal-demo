import { InfoButton, ProgressBar, SplitBar, Stat } from "@/components/kit";
import { Check } from "@/components/check";
import { type DialItem, DialSet } from "@/components/kit/dial";
import type { ReceiptRow } from "@/components/kit";
import { km, longDate, money } from "@/lib/format";
import type { HomeMoney } from "@/server/money";
import { boardMoneyValues } from "@/server/figures/registry";

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const $ = (v: unknown) => (typeof v === "number" ? money(v, false) : "not set");
const compact = (n: number) => `$${new Intl.NumberFormat("en-CA", { notation: "compact", maximumFractionDigits: 1 }).format(n)}`;
const $c = (v: unknown) => (typeof v === "number" ? money(v, true) : "not set");

/** A receipt row whose value is a setting: tapping it opens the edit sheet. */
function setting(m: HomeMoney, k: string, label: string, show: (v: unknown) => string, extra?: Pick<ReceiptRow, "op" | "note">): ReceiptRow {
  const v = m.inputs.settings[k];
  return { ...extra, label, value: show(v), edit: { setting: k, value: v } };
}

export function PaidOffInfo({ m }: { m: HomeMoney }) {
  const g = m.goal;
  const L = g.loan;
  const c = m.contributions;
  const j = m.jar;
  const covers = L.payment > 0 ? g.paceMonthly / L.payment : 0;
  const good = g.paceMonthly >= L.payment;
  const pctGoal = Math.round(c.split * 100);
  const share = 100 - pctGoal;
  const jarShare = 1 - c.split;
  return (
<InfoButton
            title="Paid off"
            figureIds={["money.paidPct", "money.paidOff", "money.loanBalance", "money.projected"]}
            changeHref="/settings"
            graphic={
              <SplitBar
                parts={[
                  { label: "Down payment", value: L.down, tone: "accent" },
                  { label: "Bank payments", value: L.paidSoFar, tone: "info" },
                  { label: "Still to pay", value: Math.max(0, g.total - g.paidOff), tone: "muted" },
                ]}
              />
            }
            math={[
              setting(m, "car_price_total", "Price with tax and freight", $),
              setting(m, "down_payment", "Down payment", $, { op: "−" }),
              { op: "=", label: "Borrowed", value: money(L.principal, false) },
              setting(m, "loan_rate_pct", "Interest a year", (v) => (typeof v === "number" ? `${v}%` : "not set")),
              setting(m, "loan_payment_month", "Payment each month", $, { note: `${L.months} payments needed` }),
              { op: "+", label: "Interest over the whole loan", value: money(L.totalInterest, false) },
              { op: "=", label: "Goal: the car's full cost", value: money(g.total, false), note: "price with tax and freight + all interest" },
              { op: "÷", label: "Months of payments", value: `${g.term}` },
              { op: "=", label: "Car should earn each month", value: money(g.neededMonthly, true) },
            ]}
          >
            <p>
              Paid off is real money from your bank account: the {money(L.down, false)} down payment plus {L.paidCount} payments of{" "}
              {money(L.payment, false)}.
            </p>
            <p>
              {money(g.total, false)} is the car's full cost: {money(L.priceTotal, false)} with tax and freight plus {money(L.totalInterest, false)} of
              interest.
            </p>
          </InfoButton>
  );
}

export function EarnedBackInfo({ m }: { m: HomeMoney }) {
  const g = m.goal;
  const L = g.loan;
  const c = m.contributions;
  const j = m.jar;
  const covers = L.payment > 0 ? g.paceMonthly / L.payment : 0;
  const good = g.paceMonthly >= L.payment;
  const pctGoal = Math.round(c.split * 100);
  const share = 100 - pctGoal;
  const jarShare = 1 - c.split;
  return (
<InfoButton
            title="Earned back"
            figureIds={["money.earnedBack", "money.realCost"]}
            changeHref="/settings"
            graphic={
              <SplitBar
                parts={[
                  { label: `${pctGoal}% of Uber`, value: c.uber * c.split, tone: "info" },
                  { label: "Gas saved", value: c.gasSaved, tone: "good" },
                ]}
              />
            }
            math={[
              { label: "Down payment", value: $c(m.inputs.settings.down_payment) },
              { op: "+", label: "Bank payments made", value: money(L.paidSoFar, true), note: `${L.paidCount} × ${money(L.payment, false)}` },
              { op: "=", label: "Paid off", value: money(g.paidOff, true) },
              { label: "Uber earnings", value: money(c.uber, true) },
              setting(m, "split_payoff_pct", "Share to the goal", (v) => (typeof v === "number" ? `${v}%` : "–"), { op: "×", note: "the rest goes to the jar" }),
              { op: "+", label: "Gas saved (all of it)", value: money(c.gasSaved, true) },
              { op: "=", label: "Earned back", value: money(g.earnedBack, true) },
              { label: "Real cost to you so far", value: money(g.outOfPocket, true), note: "paid off − earned back" },
            ]}
          >
            <p>
              You keep your Uber money, but the car made it. {pctGoal}% of Uber plus all the gas you did not buy counts as the car paying you
              back.
            </p>
            <p>So far the car has really cost you {money(g.outOfPocket, false)}.</p>
          </InfoButton>
  );
}

export function CoversInfo({ m }: { m: HomeMoney }) {
  const g = m.goal;
  const L = g.loan;
  const c = m.contributions;
  const j = m.jar;
  const covers = L.payment > 0 ? g.paceMonthly / L.payment : 0;
  const good = g.paceMonthly >= L.payment;
  const pctGoal = Math.round(c.split * 100);
  const share = 100 - pctGoal;
  const jarShare = 1 - c.split;
  return (
<InfoButton
            title="Car covers"
            figureIds={["money.covers"]}
            graphic={
              <div>
                <ProgressBar value={Math.min(1, covers)} tone={good ? "good" : "warn"} label="Share of each payment the car covers" />
                <p className="t-caption mt-2 text-text-2">
                  {money(g.paceMonthly, false)} of {money(L.payment, false)}
                </p>
              </div>
            }
          >
            <p>
              {g.paceMonthly <= 0
                ? `Nothing has come in yet, so the whole ${money(L.payment, false)} payment comes from your own pocket.`
                : good
                  ? `Lately the car earns back about ${money(g.paceMonthly, false)} a month, more than the ${money(L.payment, false)} payment. The car pays for itself.`
                  : `Lately the car earns back about ${money(g.paceMonthly, false)} a month, ${money(L.payment - g.paceMonthly, false)} short of the ${money(L.payment, false)} payment. That part comes from your own pocket.`}
            </p>
            <p>This looks at the last 90 days.</p>
          </InfoButton>
  );
}

export function JarInfo({ m }: { m: HomeMoney }) {
  const g = m.goal;
  const L = g.loan;
  const c = m.contributions;
  const j = m.jar;
  const covers = L.payment > 0 ? g.paceMonthly / L.payment : 0;
  const good = g.paceMonthly >= L.payment;
  const pctGoal = Math.round(c.split * 100);
  const share = 100 - pctGoal;
  const jarShare = 1 - c.split;
  return (
<InfoButton
            title={`The ${share}% jar`}
            figureIds={["money.jar"]}
            changeHref="/settings"
            graphic={
              <SplitBar
                parts={[
                  { label: "In", value: c.uber * jarShare, tone: "good" },
                  { label: "Out", value: j.expensesTotal, tone: "bad" },
                ]}
              />
            }
            math={[
              { label: "Uber earnings", value: money(c.uber, true) },
              { op: "×", label: "Share to the jar", value: `${share}%`, note: "gas saved doesn't go here" },
              { op: "−", label: "Expenses", value: money(j.expensesTotal, true) },
              { op: "=", label: "Jar", value: money(j.balance, true) },
              setting(m, "fsd_month_price", "FSD a month, before tax", (v) => (typeof v === "number" ? money(v, false) : "not set")),
              setting(m, "fsd_goal_months", "Months to save for", (v) => `${v ?? 2}`),
              { label: "FSD price × months", value: j.fsdNeeded == null ? "–" : money(j.fsdNeeded, true) },
            ]}
          >
            <p>
              The other {share}% of Uber goes to the jar for extras like FSD, minus what you spent on expenses.
              {j.balance < 0 && " Expenses are ahead of savings for now."}
            </p>
            {j.fsdPrice != null && !j.fsdReady && (
              <p>
                {money((j.fsdNeeded ?? 0) - Math.max(0, j.balance), false)} more for {j.fsdGoalMonths} {j.fsdGoalMonths === 1 ? "month" : "months"} of
                FSD.
              </p>
            )}
          </InfoButton>
  );
}

/** The four money tiles. Every explanation lives behind that tile's "i". */
export function MoneyTiles({ m }: { m: HomeMoney }) {
  const g = m.goal;
  const L = g.loan;
  const c = m.contributions;
  const j = m.jar;
  const pct = Math.min(100, g.pct * 100);
  const covers = L.payment > 0 ? g.paceMonthly / L.payment : 0;
  const good = g.paceMonthly >= L.payment;
  const pctGoal = Math.round(c.split * 100);
  const share = 100 - pctGoal;
  const jarShare = 1 - c.split;

  const fsd =
    j.fsdPrice == null
      ? "FSD: set the price"
      : j.fsdReady
        ? `FSD: yes, for ${j.fsdMonths} ${j.fsdMonths === 1 ? "month" : "months"}`
        : "FSD: not yet";

  return (
    <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
      <Stat
        label="Paid off"
        value={money(g.paidOff, false)}
        note={`${pct < 1 ? pct.toFixed(1) : Math.round(pct)}% of ${money(g.total, false)}`}
        progress={{ value: g.pct }}
        href="/money"
        info={<PaidOffInfo m={m} />}
      />

      <Stat
        label="Earned back"
        value={money(g.earnedBack, false)}
        note="Uber and gas saved"
        href="/money"
        info={<EarnedBackInfo m={m} />}
      />

      <Stat
        label="Car covers"
        value={`${Math.round(covers * 100)}`}
        unit="%"
        tone={good ? "good" : "warn"}
        note={`of each ${money(L.payment, false)} payment`}
        href="/money"
        info={<CoversInfo m={m} />}
      />

      <Stat
        label={`The ${share}% jar`}
        value={money(j.balance, false)}
        tone={j.balance < 0 ? "bad" : undefined}
        note={fsd}
        href="/money"
        info={<JarInfo m={m} />}
      />
    </div>
  );
}

/** "November so far": four tiles. The odometer-gap note and the gas maths sit behind "i". */
export function MonthTiles({ m }: { m: HomeMoney }) {
  const t = m.month;
  const b = m.basis;
  const l100Key = b.compare === "rav4" ? "compare_rav4_l100" : "compare_civic_l100";
  const perKmGas = (b.l100 / 100) * (b.gasPrice ?? 0);
  const recordedKm = Math.max(0, t.km - t.unrecordedKm);
  return (
    <section aria-labelledby="month">
      <h2 id="month" className="t-title-2 mb-3">
        {t.label} so far
      </h2>
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <Stat
          label="Driven"
          value={km(t.km)}
          unit="km"
          info={
            <InfoButton
              title="Driven"
              figureIds={["month.km", "month.uberKm", "month.uber"]}
              graphic={
                t.unrecordedKm > 1 ? (
                  <SplitBar
                    parts={[
                      { label: "Recorded by TeslaMate", value: recordedKm, tone: "info" },
                      { label: "Odometer only", value: t.unrecordedKm, tone: "warn" },
                    ]}
                  />
                ) : undefined
              }
            >
              <p>
                {t.unrecordedKm > 1
                  ? `${km(t.unrecordedKm)} km came from the odometer while TeslaMate was offline.`
                  : "Everything this month was recorded by TeslaMate."}
              </p>
            </InfoButton>
          }
        />
        <Stat label="For Uber" value={km(t.uberKm)} unit="km" note="from tagged sessions" />
        <Stat
          label="Landlord bill"
          value={money(t.landlordBill)}
          note={`${km(t.landlordKwh)} kWh`}
          info={
            <InfoButton
              title="Landlord bill"
              figureIds={["month.landlordBill", "month.landlordKwh"]}
              changeHref="/charging"
              changeLabel="Open Charging"
              math={[
                { label: "Home charging", value: `${km(t.landlordKwh)} kWh` },
                {
                  op: "×",
                  label: "Landlord price",
                  value: m.inputs.landlord != null ? `$${m.inputs.landlord.toFixed(4)}` : "–",
                  edit: { price: "landlord", value: m.inputs.landlord },
                },
                { op: "=", label: "Bill so far", value: money(t.landlordBill, true) },
              ]}
            >
              <p>Home kWh times the landlord's price. Fast chargers are not included. Home kWh you entered by hand are.</p>
            </InfoButton>
          }
        />
        <Stat
          label="Gas saved"
          value={money(t.gasSaved)}
          note={`vs a ${b.carName}`}
          info={
            <InfoButton
              title="Gas saved"
              figureIds={["month.gasSaved"]}
              changeHref="/settings"
              graphic={
                <SplitBar
                  parts={[
                    { label: `Gas ${(perKmGas * 100).toFixed(1)}¢ per km`, value: perKmGas, tone: "warn" },
                    { label: `Electricity ${(b.elecPerKm * 100).toFixed(1)}¢ per km`, value: b.elecPerKm, tone: "good" },
                  ]}
                />
              }
              math={[
                setting(m, "compare_default", "Gas car", (v) => (v === "rav4" ? "RAV4 Hybrid" : "Civic Hybrid")),
                setting(m, l100Key, "Uses", (v) => `${v} L/100 km`),
                {
                  op: "×",
                  label: "Gas price",
                  value: m.inputs.gas != null ? `${money(m.inputs.gas, true)}/L` : "–",
                  edit: { price: "gas", value: m.inputs.gas },
                  note: b.gasNote?.startsWith("NRCan") && b.gasFrom ? `Demo region average, week of ${day(b.gasFrom)}, updates by itself` : undefined,
                },
                { op: "=", label: "Gas per km", value: `${(perKmGas * 100).toFixed(2)}¢` },
                {
                  op: "−",
                  label: "Electricity per km",
                  value: `${(b.elecPerKm * 100).toFixed(2)}¢`,
                  note: `${b.wallKwhPer100.toFixed(1)} kWh/100 km × ${(b.avgRate * 100).toFixed(1)}¢ a kWh`,
                },
                { op: "=", label: "Saved per km", value: `${((perKmGas - b.elecPerKm) * 100).toFixed(2)}¢` },
                { op: "×", label: `Km in ${t.label}`, value: km(t.km) },
                { op: "=", label: "Gas saved", value: money(t.gasSaved, true) },
              ]}
            >
              <p>What the same km would have cost in a {b.carName}, minus your electricity. Prices count from the day they changed.</p>
            </InfoButton>
          }
        />
      </div>
      {Object.entries(boardMoneyValues(m)).filter(([id]) => id.startsWith("month.")).map(([id, value]) => <Check key={id} name={id} value={value} />)}
    </section>
  );
}

export { longDate };

/** F1: the three dials (paid off, earned back against the payment, the jar). Same figures and receipts as the four tiles. */
export function MoneyDials({ m, size, href, travel }: { m: HomeMoney; size?: number; href?: string; travel?: boolean }) {
  const g = m.goal;
  const L = g.loan;
  const j = m.jar;
  const pct = Math.min(100, g.pct * 100);
  const covers = L.payment > 0 ? g.paceMonthly / L.payment : 0;
  const scale = Math.max(L.payment * 1.5, g.paceMonthly * 1.1, 1);
  const share = 100 - Math.round(m.contributions.split * 100);
  const fsd = j.fsdPrice == null ? "FSD: set the price" : j.fsdReady ? `FSD: yes, for ${j.fsdMonths} ${j.fsdMonths === 1 ? "month" : "months"}` : "FSD: not yet";
  const items: DialItem[] = [
    {
      key: "paid",
      title: "Paid off",
      value: g.pct,
      center: <p className="t-title-1 figure">{pct < 1 ? pct.toFixed(1) : Math.round(pct)}<span className="unit">%</span></p>,
      caption: `${money(g.paidOff, false)} of ${money(g.total, false)}`,
      label: `Paid off, ${Math.round(pct)} percent`,
      info: <PaidOffInfo m={m} />,
      caseback: { inputs: [{ label: "Paid so far", text: money(g.paidOff, false), short: compact(g.paidOff) }, { label: "Full cost", text: money(g.total, false), short: compact(g.total) }], result: `${pct < 1 ? pct.toFixed(1) : Math.round(pct)}%` },
      href,
    },
    {
      key: "covers",
      title: "Earned back",
      value: g.paceMonthly / scale,
      tick: L.payment / scale,
      tone: covers >= 1 ? "good" : "warn",
      center: <p className="t-title-1 figure">{Math.round(covers * 100)}<span className="unit">%</span></p>,
      caption: `of each ${money(L.payment, false)} payment`,
      label: `The car covers ${Math.round(covers * 100)} percent of each payment`,
      info: <CoversInfo m={m} />,
      caseback: { inputs: [{ label: "Earned back each month", text: money(g.paceMonthly, false), short: compact(g.paceMonthly) }, { label: "Monthly payment", text: money(L.payment, false), short: compact(L.payment) }], result: `${Math.round(covers * 100)}%` },
      href,
    },
    {
      key: "jar",
      title: `The ${share}% jar`,
      value: j.fsdNeeded ? Math.max(0, j.balance) / j.fsdNeeded : 0,
      tone: j.balance < 0 ? "bad" : "accent",
      center: <p className="t-title-2 figure">{money(j.balance, false)}</p>,
      caption: fsd,
      label: `The jar holds ${money(j.balance, false)}. ${fsd}`,
      info: <JarInfo m={m} />,
      caseback: { inputs: [{ label: "Uber earnings", text: money(m.contributions.uber, false), short: compact(m.contributions.uber) }, { label: "Jar share", text: `${share}%`, short: `${share}%` }, { label: "Expenses", text: money(j.expensesTotal, false), short: compact(j.expensesTotal) }], result: money(j.balance, false) },
      href,
    },
  ];
  const figures = boardMoneyValues(m);
  return <>
    <DialSet items={items} size={size} travel={travel} />
    {(["money.paidPct", "money.covers", "money.jar", "money.paidOff"] as const).map((id) => <Check key={id} name={id} value={figures[id]} />)}
  </>;
}
