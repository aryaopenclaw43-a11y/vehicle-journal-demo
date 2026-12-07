import { cookies } from "next/headers";
import Link from "next/link";

import { InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { FloatingReadings } from "@/components/kit/floating-readings";
import { PlainDateField } from "@/components/kit/plain-date-field";
import { PageHeader } from "@/components/page-header";
import { longDate, money } from "@/lib/format";
import type { PlanResult } from "@/lib/planner";
import { offsetDay } from "@/lib/timeline";
import { today } from "@/server/journal-data";
import {
  getFuture,
  getHydroWhatIf,
  getMeter,
  getRealCost,
  getTarget,
  recordedForecastMonths,
} from "@/server/money-instruments";

import { GasSavingsChart } from "../_components/gas-savings-chart";
import { PaidStamp } from "../_components/paid-stamp";
import { InstrumentPanel } from "./panel";

const tabs = [
  ["meter", "The Meter"],
  ["target", "Savings target"],
  ["future", "Future"],
  ["cost", "Real cost"],
  ["hydro", "Hydro what-if"],
  ["looks", "Money looks"],
] as const;
type View = (typeof tabs)[number][0];
const field = "min-h-11 w-full min-w-0 rounded-xl border bg-surface-1 px-3";
const control = "inline-flex min-h-11 items-center rounded-xl border px-3 text-champagne";
const result = (p: PlanResult | null) =>
  !p ? "Insufficient inputs" : !p.ok ? "No finish within the 50-year model" : (p.endDate ?? "Paid off");

function Amounts({ rows }: { rows: [string, number | null][] }) {
  return (
    <dl className="grid gap-2">
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-wrap justify-between gap-2 border-b py-1">
          <dt>{label}</dt>
          <dd>{value == null ? "Not available" : money(value, true)}</dd>
        </div>
      ))}
    </dl>
  );
}

async function ViewContent({ view, q }: { view: View; q: { rate?: string; amount?: string; by?: string } }) {
  if (view === "meter") {
    const d = await getMeter();
    const rows: [string, number | null][] = [
      ["Daily share of payment", d.loan],
      ["Daily share of insurance", d.insurance],
      ["Completed charging cost", d.energy],
      ["Wear allowance (estimate)", d.wear],
      ["Entered Uber toward payoff", d.uber],
      ["Gas saved (estimate)", d.gas],
      ["Net running estimate", d.net],
    ];
    return (
      <Card
        title="Today’s running account"
        info={
          <InfoButton title="The Meter">
            <p>
              Loan payment and insurance are divided by the calendar days in the month. Charging uses completed sessions
              and existing prices. Wear uses recorded km and the usual allowance. Entered Uber uses the payoff share.
              Gas saved is from the existing comparison model.
            </p>
          </InfoButton>
        }
      >
        <Amounts rows={rows} />
        <FloatingReadings
          title="The Meter"
          note="Today’s running estimate"
          financial
          className="mt-3"
          rows={rows.map(([label, value]) => ({ label, value: value == null ? "Not available" : money(value, true) }))}
        />
      </Card>
    );
  }
  if (view === "target") {
    const r = await getTarget(q.amount ? Number(q.amount) : null, q.by ?? null);
    const currentDay = today();
    return (
      <>
        <Card title="I need this much by then">
          <form className="grid gap-2 sm:grid-cols-2" action="/money/instruments">
            <input type="hidden" name="view" value="target" />
            <label className="grid min-w-0 gap-1">
              Target (CAD)
              <input
                className={field}
                type="number"
                name="amount"
                min="1"
                max="100000"
                step=".01"
                defaultValue={q.amount}
                required
              />
            </label>
            <PlainDateField
              label="Deadline"
              name="by"
              today={currentDay}
              min={currentDay}
              max={offsetDay(currentDay, 365)}
              defaultValue={q.by ?? offsetDay(currentDay, 30)}
              required
              className={field}
            />
            <div>
              <button type="submit" className={control}>
                Estimate
              </button>
            </div>
          </form>
        </Card>
        {q.amount && (
          <Card title="Suggested evenings">
            {r ? (
              <div className="grid gap-2">
                <p>
                  About {r.evenings} evenings at {money(r.perEvening, true)} per evening toward payoff (estimate).
                </p>
                <p>
                  {r.available} supported dates before the deadline.{" "}
                  {r.fits ? "The target fits the sampled schedule." : "The sampled schedule has too few dates."}
                </p>
                <ul>
                  {r.dates.map((d) => (
                    <li key={d.day}>
                      {d.day} · {d.weekday} {d.block.toLowerCase()} · {d.shifts} shifts
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p>Not enough yet. This estimate needs the usual evening sample and earlier comparable shifts.</p>
            )}
          </Card>
        )}
      </>
    );
  }
  if (view === "hydro") {
    const r = await getHydroWhatIf(q.rate ? Number(q.rate) : null);
    return (
      <>
        <Card title="Home electricity rate">
          <form action="/money/instruments" className="grid gap-2">
            <input type="hidden" name="view" value="hydro" />
            <label className="grid min-w-0 gap-1">
              CAD per kWh
              <input
                className={field}
                type="number"
                name="rate"
                min="0"
                max="5"
                step=".0001"
                defaultValue={q.rate}
                required
              />
            </label>
            <div>
              <button type="submit" className={control}>
                Compare bills
              </button>
            </div>
          </form>
        </Card>
        {r && (
          <>
            <Card title="Last three recorded bills">
              <ul className="grid gap-2">
                {r.recent.map((row) => (
                  <li key={row.month}>
                    {longDate(`${row.month}-01`)} · {money(row.actual, true)} saved bill · {money(row.whatIf, true)} at
                    this rate
                  </li>
                ))}
              </ul>
              {!r.recent.length && <p>No completed home charging months yet.</p>}
            </Card>
            <Card title="Next twelve months · estimate">
              <ul className="grid gap-2">
                {r.forecast.map((row) => (
                  <li key={row.month}>
                    {longDate(`${row.month}-01`)} ·{" "}
                    {row.cost == null ? "Not enough history" : `${money(row.cost, true)} · ${row.basis}`}
                  </li>
                ))}
              </ul>
            </Card>
          </>
        )}
      </>
    );
  }
  if (view === "cost") {
    const d = await getRealCost();
    const scale = Math.max(1, ...d.rows.map((row) => row.total));
    return (
      <>
        <Card title="Emergency runway">
          <p>
            {d.months == null
              ? "Not enough complete months."
              : `${d.months.toFixed(1)} months of costs (estimate), using the average of ${d.count} full months.`}
          </p>
          <Amounts
            rows={[
              ["Jar balance", d.jar],
              ["Average monthly cost", d.average],
            ]}
          />
        </Card>
        <Card
          title="Estimated cost per kilometre"
          info={
            <InfoButton title="Cost per kilometre">
              <p>
                Scheduled loan payments, insurance due, estimated electricity and entered expenses divided by km. The
                energy-only figure uses the same estimated electricity and distance.
              </p>
            </InfoButton>
          }
        >
          <ul className="grid gap-4">
            {d.rows.map((row) => (
              <li className="grid gap-1" key={row.day}>
                <strong>
                  {longDate(row.day)}
                  {!row.complete && " · partial month"}
                </strong>
                <p>
                  {row.km > 0
                    ? `${money(row.total / row.km, true)}/km all in · ${money(row.energy / row.km, true)}/km energy only`
                    : "No km in this period"}
                </p>
                <div aria-hidden className="flex h-2 w-full overflow-hidden rounded-full bg-surface-3">
                  {[row.loan, row.insurance, row.energy, row.expenses].map((v, i) => (
                    <span
                      key={i}
                      style={{
                        width: `${(Math.max(0, v) / scale) * 100}%`,
                        background: ["var(--champagne)", "var(--info)", "var(--good)", "var(--warn)"][i],
                      }}
                    />
                  ))}
                </div>
                <p className="text-xs text-text-2">
                  Loan {money(row.loan)} · insurance {money(row.insurance)} · energy {money(row.energy)} · expenses{" "}
                  {money(row.expenses)}
                </p>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Break-even day" subtitle="When cumulative earned back first met the month’s costs">
          <ul className="grid gap-2">
            {d.breaks.map((row) => (
              <li key={row.month}>
                <strong>{longDate(row.month)}</strong> ·{" "}
                {row.reached
                  ? `Reached on ${row.reached}`
                  : row.projected
                    ? `Not yet · projected ${row.projected}`
                    : "Not reached"}
              </li>
            ))}
          </ul>
          <p className="text-sm text-text-2">
            Current-month estimate includes scheduled payments and insurance, plus energy and expenses recorded so far.
          </p>
        </Card>
        <Card title="Weekly gas price and savings" subtitle="NRCan weekly price and the existing gas-savings estimate">
          {d.gas.length ? (
            <>
              <GasSavingsChart rows={d.gas} />
              <ul className="grid gap-2">
                {d.gas.map((row) => (
                  <li key={row.day}>
                    Week ending {row.day} · {money(row.price, true)}/L · {money(row.saved, true)} saved (estimate)
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>No comparable NRCan price weeks are recorded.</p>
          )}
        </Card>
      </>
    );
  }

  const rate = q.rate ? Number(q.rate) : null;
  const plan = await getFuture(rate != null && Number.isFinite(rate) && rate >= 0 && rate <= 40 ? rate : undefined);
  if (view === "looks") {
    const paid = Math.max(0, plan.principal - plan.currentBalance);
    const fullCount = Math.ceil(plan.principal / 10);
    const dotCount = Math.min(20_000, fullCount);
    const paidCount =
      fullCount > 20_000 ? Math.floor((paid / plan.principal) * dotCount) : Math.min(dotCount, Math.floor(paid / 10));
    const height = Math.max(1, Math.ceil(dotCount / 100));
    const dots = (count: number, ink: string) => (
      <>
        <rect width="100" height={Math.floor(count / 100)} fill={ink} />
        <rect width={count % 100} y={Math.floor(count / 100)} height="1" fill={ink} />
      </>
    );
    return (
      <>
        <Card title="The Scales" subtitle="This month's costs against what the car earns back">
          {(() => {
            const cost = [plan.scales.payment, plan.scales.insurance, plan.scales.electricity].reduce<number>(
              (a, b) => a + (b ?? 0),
              0,
            );
            const back = [plan.scales.uber, plan.scales.saved].reduce<number>((a, b) => a + (b ?? 0), 0);
            return (
              <figure className="relative mx-auto mb-3 max-w-lg overflow-hidden rounded-2xl bg-black">
                {/* biome-ignore lint/performance/noImgElement: a small local illustration */}
                <img
                  src="/views/money/scales/brass-balance-960.webp"
                  srcSet="/views/money/scales/brass-balance-720.webp 720w, /views/money/scales/brass-balance-960.webp 960w"
                  sizes="(min-width: 1024px) 720px, 100vw"
                  alt="Brass balance scales (an illustration; the figures on the pans are your real ones)"
                  className="block w-full"
                  loading="lazy"
                />
                <figcaption
                  className="pointer-events-none absolute inset-x-0 bottom-[14%] flex justify-between px-[12%] text-center text-sm font-semibold text-white"
                  data-private
                >
                  <span className="w-[34%] rounded-lg bg-black/60 px-2 py-1">
                    Costs
                    <br />
                    {money(cost, true)}
                  </span>
                  <span className="w-[34%] rounded-lg bg-black/60 px-2 py-1">
                    Earned back
                    <br />
                    {money(back, true)}
                  </span>
                </figcaption>
              </figure>
            );
          })()}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <h3 className="font-semibold">This month’s costs</h3>
              <Amounts
                rows={[
                  ["Monthly payment", plan.scales.payment],
                  ["Insurance", plan.scales.insurance],
                  ["Estimated electricity", plan.scales.electricity],
                ]}
              />
            </div>
            <div>
              <h3 className="font-semibold">Earned back</h3>
              <Amounts
                rows={[
                  ["Uber payoff share", plan.scales.uber],
                  ["Estimated gas saved", plan.scales.saved],
                ]}
              />
            </div>
          </div>
        </Card>
        <Card
          title="Field of dots"
          subtitle={
            fullCount <= 20_000
              ? "Each dot represents up to $10 of loan principal"
              : "The field is scaled for this loan"
          }
        >
          <p>
            {money(paid, true)} principal paid · {money(plan.currentBalance, true)} outstanding
          </p>
          <svg
            viewBox={`0 0 100 ${height}`}
            className="w-full"
            role="img"
            aria-label="Paid principal in gold and remaining principal in grey"
          >
            <defs>
              <pattern id="principal-dot-paid" width="1" height="1" patternUnits="userSpaceOnUse">
                <circle cx=".5" cy=".5" r=".33" fill="var(--champagne)" />
              </pattern>
              <pattern id="principal-dot-open" width="1" height="1" patternUnits="userSpaceOnUse">
                <circle cx=".5" cy=".5" r=".33" fill="var(--text-3)" />
              </pattern>
            </defs>
            {dots(dotCount, "url(#principal-dot-open)")}
            {dots(paidCount, "url(#principal-dot-paid)")}
          </svg>
          <p className="text-sm text-text-2">{fullCount} principal units in the loan.</p>
          <Details payments={plan.instalments} />
        </Card>
      </>
    );
  }
  const coming = await recordedForecastMonths();
  return (
    <>
      <Card title="Fast-forward" subtitle="Projection using the current payoff plan">
        <p>Projected finish {result(plan.base)}. Each checkpoint follows the existing payment and lump-sum model.</p>
        <ul className="grid gap-1">
          {plan.steps.map((step) => (
            <li key={step.date}>
              {step.date} · {money(step.balance, true)} remaining
              {step.lump > 0 && ` · ${money(step.lump, true)} modelled lump sum`}
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Stress test" subtitle="Projections beside the current plan">
        <ul className="grid gap-3">
          {plan.cases.map((c) => (
            <li key={c.label}>
              <strong>{c.label}</strong>
              <p className="text-sm text-text-2">{c.note}</p>
              <p>
                {result(c.result)}
                {c.result?.ok && plan.base.ok && ` · ${c.result.months - plan.base.months} additional months`}
              </p>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Multiverse" subtitle="Modelled alternatives">
        <ul className="grid gap-3">
          {plan.comparisons.map((c) => (
            <li key={c.label}>
              <strong>{c.label}</strong>
              <p>
                {c.note} {result(c.result)}.
              </p>
            </li>
          ))}
        </ul>
        <Amounts
          rows={[
            [`${plan.comparisonCar.name} modelled fuel cost to date`, plan.comparisonCar.fuel],
            [
              "All recorded charging at the current fast rate",
              plan.fastRate == null ? null : plan.recordedWallEnergy * plan.fastRate,
            ],
          ]}
        />
        <p className="text-sm text-text-2">
          The fuel and charging comparisons cover energy costs. They have no independently recorded loan terms.
        </p>
      </Card>
      <Card title="Next twelve months" subtitle="Recorded same-month reference points where available">
        <ul className="grid gap-2">
          {coming.map(({ month, previous, sample }) => (
            <li key={month}>
              <strong>{longDate(month)}</strong> ·{" "}
              {sample
                ? `Prior ${previous}: ${Math.round(sample.km)} km · ${sample.kwh.toFixed(1)} home kWh · ${money(sample.bill)} bill · ${money(sample.uber)} Uber · ${money(sample.gas)} gas saved`
                : "Too little comparable seasonal history for a forecast"}
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Interest and rate what-if" subtitle="Estimated interest still ahead">
        <Amounts
          rows={[
            ["Current plan", plan.base.interest],
            ["Without future lump sums", plan.noLumps.interest],
            ["Potential interest avoided", plan.interestSaved],
          ]}
        />
        <form action="/money/instruments" className="mt-3 grid gap-2">
          <input name="view" value="future" type="hidden" />
          <label className="grid min-w-0 gap-1">
            Annual rate (%)
            <input
              className={field}
              name="rate"
              type="number"
              min="0"
              max="40"
              step=".01"
              defaultValue={plan.rate}
              required
            />
          </label>
          <div>
            <button type="submit" className={control}>
              Run what-if
            </button>
          </div>
        </form>
        {plan.alternate && (
          <p>
            At {plan.rate}%: {result(plan.alternate)} · {money(plan.alternate.interest, true)} modelled interest.
          </p>
        )}
      </Card>
    </>
  );
}

function Details({ payments }: { payments: Awaited<ReturnType<typeof getFuture>>["instalments"] }) {
  return (
    <details>
      <summary className="min-h-11 cursor-pointer py-2">Scheduled payments due through today</summary>
      <ul>
        {payments.map((p) => (
          <li key={p.date}>
            {p.date} · {money(p.principal, true)} principal <PaidStamp />
          </li>
        ))}
      </ul>
    </details>
  );
}

export default async function MoneyInstruments({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; rate?: string; amount?: string; by?: string }>;
}) {
  const [q, jar] = await Promise.all([searchParams, cookies()]);
  const view = tabs.find(([key]) => key === q.view)?.[0] ?? "meter";
  const demo = jar.get("demo")?.value === "1";
  return (
    <div className="grid gap-4">
      <PageHeader
        title={tabs.find(([key]) => key === view)?.[1] ?? "Money instruments"}
        sub="Local figures and what-if calculations."
      />
      <nav aria-label="Money instruments" className="flex flex-wrap gap-2">
        {tabs.map(([key, label]) => (
          <Link
            key={key}
            href={`/money/instruments?view=${key}`}
            aria-current={key === view ? "page" : undefined}
            className={control}
          >
            {label}
          </Link>
        ))}
      </nav>
      {demo ? (
        <p>Money instruments are hidden in Demo.</p>
      ) : (
        <InstrumentPanel>
          <ViewContent view={view} q={q} />
        </InstrumentPanel>
      )}
    </div>
  );
}
