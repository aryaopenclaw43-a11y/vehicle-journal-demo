"use client";

import { useMemo, useState, useTransition } from "react";

import { Btn, Card, InfoButton, KSlider, Sheet } from "@/components/kit";
import { Receipt } from "@/components/kit/info-button";
import { longDate, money } from "@/lib/format";
import type { PayoffMilestone } from "@/lib/motivation";
import { useHideAmounts, usePrivacy } from "@/lib/motion-pref";
import { simulate, type PlanInput } from "@/lib/planner";
import { toast } from "@/lib/toast";
import { compareScenario, payoffDate, planSettings, scenarioInput, startingScenario, type Scenario } from "@/lib/whatif";
import { saveScenarioPlan } from "../playground/actions";
import { PayoffRoad } from "./payoff-road";

const oneDecimal = (value: number) => value.toLocaleString("en-CA", { maximumFractionDigits: 1 });
const twoDecimals = (value: number) => value.toLocaleString("en-CA", { maximumFractionDigits: 2 });
const roundUp = (value: number, unit: number) => Math.ceil(value / unit) * unit;

const PRESETS = [
  { id: "more", label: "One more evening a week" },
  { id: "weekend", label: "Every Friday and Saturday" },
  { id: "december", label: "A big December" },
  { id: "skip", label: "Skip a month" },
  { id: "reset", label: "Reset to my plan" },
] as const;
type Preset = (typeof PRESETS)[number]["id"];

function Lever({ label, reference, value, min = 0, max, step, format, onChange }: {
  label: string; reference: number; value: number; min?: number; max: number; step: number;
  format: (value: number) => string; onChange: (value: number) => void;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-separator bg-surface-1 px-4 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="t-subhead font-semibold">{label}</p>
        <p className="t-headline tabular-nums">{format(value)}</p>
      </div>
      <KSlider label={label} min={min} max={max} step={step} marker={reference} value={value} valueText={format(value)} onChange={onChange} />
      <p className="t-footnote text-text-2">Plan {format(reference)}</p>
    </div>
  );
}

function dateDifference(days: number | null, months: number | null) {
  if (days == null) return "Payoff comparison unavailable";
  if (days === 0) return "Same payoff date";
  const n = Math.abs(months ?? 0) || Math.abs(days);
  const unit = months ? "month" : "day";
  return `${n} ${unit}${n === 1 ? "" : "s"} ${days > 0 ? "sooner" : "later"}`;
}

export function Playground({ plan, gasPrice, litres, shift, asOf, bankEnd, milestones }: {
  plan: PlanInput; gasPrice: number | null; litres: number | null; shift: { median: number | null; count: number };
  asOf: string; bankEnd: string | null;
  milestones: PayoffMilestone[];
}) {
  const hide = useHideAmounts();
  const privacy = usePrivacy();
  const hidden = hide || privacy;
  const reference = useMemo(() => startingScenario(plan, shift.median, gasPrice), [plan, shift.median, gasPrice]);
  const [scenario, setScenario] = useState(reference);
  const [preset, setPreset] = useState<Preset | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [pending, run] = useTransition();
  const base = useMemo(() => simulate(plan), [plan]);
  const input = scenarioInput(plan, reference, scenario, litres);
  const result = simulate(input);
  const diff = compareScenario(base, result, reference.evenings, scenario.evenings, asOf);
  const sharedEnd = [bankEnd, base.endDate, result.endDate].filter((date): date is string => !!date).sort().at(-1);
  const cash = (value: number) => hidden ? "$•••" : money(value, true);
  const gas = (value: number) => `${cash(value)}/L`;
  const percent = (value: number) => `${oneDecimal(value)}%`;
  const oldPlan = planSettings(plan);
  const proposed = planSettings(input);
  const canSave = Object.keys(oldPlan).some((key) => oldPlan[key as keyof typeof oldPlan] !== proposed[key as keyof typeof proposed]);
  const temporary = scenario.firstMonth !== "normal" || scenario.extra > 0 || scenario.gasPrice !== reference.gasPrice;
  const nextMonth = new Date(`${plan.nextDate}T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });

  function change<K extends keyof Scenario>(key: K, value: Scenario[K]) {
    setScenario((current) => ({ ...current, [key]: value }));
    setPreset(null);
  }

  function choose(id: Preset) {
    setPreset(id);
    switch (id) {
      case "more": setScenario({ ...reference, evenings: Math.min(7, reference.evenings + 1) }); break;
      case "weekend": setScenario({ ...reference, evenings: 2 }); break;
      case "december": setScenario({ ...reference, firstMonth: "double" }); break;
      case "skip": setScenario({ ...reference, firstMonth: "skip" }); break;
      case "reset": setScenario(reference); break;
    }
  }

  return (
    <>
      <Card title="The payoff road" info={<InfoButton title="Playground assumptions" math={[
        { label: "Your monthly Uber plan", value: cash(plan.uberMonthly) },
        { label: "What-if monthly Uber", value: cash(input.uberMonthly) },
        { label: "What-if monthly gas savings", value: cash(input.gasMonthly) },
      ]}>
        <p>Evenings each week × earnings per evening × 4.348 weeks gives monthly Uber earnings. A one-time payment reduces the starting balance. The same payoff simulator runs both plans.</p>
        <p>Changing gas price adds the price difference × estimated litres from your recent driving pace. The simulator uses positive gas savings for lump sums.</p>
      </InfoButton>}>
        <div data-payoff-comparison className="grid grid-cols-2 gap-2 sm:gap-4">
          {([{ label: "Your plan", tone: "plan", result: base }, { label: "What if", tone: "scenario", result }] as const).map((road) => (
            <section key={road.tone} aria-label={road.label} className="min-w-0 rounded-lg border border-separator bg-surface-2/60 p-2 sm:p-4">
              <p className={`t-label ${road.tone === "plan" ? "text-champagne" : "text-text-2"}`}>{road.label}</p>
              <p data-payoff-date={road.tone} className="t-headline tabular-nums">{payoffDate(road.result)}</p>
              <PayoffRoad endDate={road.result.endDate} lumps={road.result.lumps} bankEnd={bankEnd} targetDate={null}
                paidPct={0} onTrack={false} asOf={asOf} sharedEnd={sharedEnd} comparison={road.tone} milestones={road.tone === "plan" ? milestones : undefined} />
            </section>
          ))}
        </div>
        <div aria-live="polite" className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <p className="t-title-1 figure">{dateDifference(diff.days, diff.months)}</p>
          {diff.interest != null && <p className="t-subhead text-text-2">
            {diff.interest ? `${cash(Math.abs(diff.interest))} ${diff.interest > 0 ? "less" : "more"} interest` : "Same projected interest"}
          </p>}
        </div>
        {milestones.length > 0 && (
          <div className="mt-4 border-t border-separator pt-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="t-headline">Milestones ahead</h2>
              <InfoButton title="Milestones ahead"><p>These diamonds mark projected tenths of the original loan principal paid. Dates use the current plan’s regular payments and simulated lump sums.</p></InfoButton>
            </div>
            <ul className="grid gap-2 sm:grid-cols-3">
              {milestones.map(({ percent, date }) => {
                const weeks = Math.round((Date.parse(date) - Date.parse(asOf)) / (7 * 86_400_000));
                return <li key={percent} className="flex flex-wrap items-baseline justify-between gap-x-2 rounded-lg border border-separator px-3 py-2 sm:block">
                  <p className="t-headline">{percent}% of principal paid</p>
                  <p className="t-footnote text-text-2">{weeks > 0 && weeks <= 12 ? `About ${weeks} ${weeks === 1 ? "week" : "weeks"}` : `Estimated ${longDate(date)}`}</p>
                </li>;
              })}
            </ul>
          </div>
        )}
      </Card>

      <section aria-label="Scenario controls" className="min-w-0 overflow-hidden rounded-[24px] border border-separator bg-surface-2 shadow-[var(--card-highlight)]">
        <div className="px-4 pt-4 sm:px-5">
          <h2 className="t-headline">Scenario controls</h2>
          <p className="t-footnote mt-1 text-text-2">
            {shift.median != null
              ? `Usual evening ${cash(shift.median)} · median of ${shift.count} recent shifts with daily entries.`
              : "Usual evening unavailable. The starting values split your existing monthly plan into one evening per week when it has Uber income."}
          </p>
        </div>
        <div className="max-md:max-h-[48dvh] max-md:overflow-y-auto max-md:overscroll-contain px-4 py-3 sm:px-5">
          <fieldset className="mb-4 flex flex-wrap gap-2"><legend className="sr-only">Scenario presets</legend>
            {PRESETS.map(({ id, label }) => <Btn key={id} aria-pressed={preset === id} variant={preset === id ? "primary" : "secondary"}
              className="px-3 text-sm" onClick={() => choose(id)}>{label}</Btn>)}
          </fieldset>
          {scenario.firstMonth !== "normal" && <p className="t-footnote mb-3 text-text-2">
            {scenario.firstMonth === "skip" ? `Uses zero Uber income for ${nextMonth} only.` : `Models a big December by doubling Uber income in the first projected month (${nextMonth}).`}
          </p>}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            <Lever label="Uber evenings a week" reference={reference.evenings} value={scenario.evenings}
              max={7} step={0.25} format={twoDecimals} onChange={(value) => change("evenings", value)} />
            {!hidden && <Lever label="Earnings per evening" reference={reference.perEvening} value={scenario.perEvening}
              max={Math.max(500, roundUp(reference.perEvening * 2, 25))} step={5} format={cash} onChange={(value) => change("perEvening", value)} />}
            <Lever label="Share of Uber saved" reference={reference.savePct} value={scenario.savePct}
              max={100} step={1} format={percent} onChange={(value) => change("savePct", value)} />
            {!hidden && <>
              <Lever label="Lump-sum size" reference={reference.lumpSum} value={scenario.lumpSum} min={100}
                max={Math.max(10_000, Math.min(100_000, roundUp(reference.lumpSum * 2, 100)))} step={100} format={cash} onChange={(value) => change("lumpSum", value)} />
              <Lever label="One-time extra payment" reference={0} value={scenario.extra}
                max={Math.max(1, Math.ceil(plan.balance))} step={Math.max(1, plan.balance >= 2500 ? 50 : 1)} format={cash} onChange={(value) => change("extra", Math.min(plan.balance, value))} />
              {reference.gasPrice != null && scenario.gasPrice != null && litres != null
                ? <Lever label="Gas price per litre" reference={reference.gasPrice} value={scenario.gasPrice}
                  max={Math.max(5, roundUp(reference.gasPrice, 1))} step={0.01} format={gas} onChange={(value) => change("gasPrice", value)} />
                : <p className="t-footnote text-text-2">Gas price scenarios need a reference price and recorded driving.</p>}
            </>}
          </div>
          {hidden && <p className="t-footnote mt-3 text-text-2">Dollar controls are hidden while amounts are masked.</p>}
        </div>
      </section>

      <div className="grid gap-3 md:grid-cols-3">
        <Card title="What-if payoff"><p className="t-title-2 figure">{payoffDate(result)}</p></Card>
        <Card title="Estimated evenings to payoff">
          <p className="t-title-2 figure">{diff.scenarioEvenings == null ? "—" : diff.scenarioEvenings.toLocaleString("en-CA")}</p>
          {diff.plannedEvenings != null && <p className="t-footnote text-text-2">Your plan {diff.plannedEvenings.toLocaleString("en-CA")}</p>}
        </Card>
        <Card title="Days closer per extra evening" info={<InfoButton title="Days per extra evening"><p>Divide the days gained by the extra evenings worked up to the what-if payoff date. This is an estimate averaged over the scenario.</p></InfoButton>}>
          <p className="t-title-2 figure">{diff.daysPerEvening == null ? "—" : oneDecimal(diff.daysPerEvening)}</p>
          {diff.daysPerEvening == null && <p className="t-footnote text-text-2">Available when extra evenings bring the finish date forward.</p>}
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Btn variant="primary" disabled={!canSave || hidden} onClick={() => { setError(""); setConfirm(true); }}>Make this my plan</Btn>
        <p className="t-footnote text-text-2">
          {hidden ? "Show amounts to review changes." : temporary ? "Gas prices, one-time payments and single-month presets stay in this scenario." : "Your settings change when you confirm."}
        </p>
      </div>

      <Sheet open={confirm} onOpenChange={(open) => { if (!pending) setConfirm(open); }} title="Make this my plan">
        <div className="space-y-4">
          <p className="t-subhead text-text-2">Review the current plan and the proposed settings.</p>
          <Receipt rows={[
            { label: "Uber earnings a month", value: cash(proposed.uberMonthly), note: `Current ${cash(oldPlan.uberMonthly)}` },
            { label: "Share of Uber saved", value: percent(proposed.savePct), note: `Current ${percent(oldPlan.savePct)}` },
            { label: "Lump-sum size", value: cash(proposed.lumpSum), note: `Current ${cash(oldPlan.lumpSum)}` },
          ]} />
          {temporary && <p className="t-footnote text-text-2">The gas price, one-time payment and single-month options apply to the Playground only.</p>}
          {error && <p role="alert" className="t-footnote text-bad">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Btn disabled={pending} onClick={() => setConfirm(false)}>Cancel</Btn>
            <Btn variant="primary" disabled={pending || hidden} onClick={() => run(async () => {
              const saved = await saveScenarioPlan(oldPlan, proposed);
              if (saved.ok) { toast.success(saved.message); setConfirm(false); }
              else setError(saved.message);
            })}>Save planner settings</Btn>
          </div>
        </div>
      </Sheet>
    </>
  );
}
