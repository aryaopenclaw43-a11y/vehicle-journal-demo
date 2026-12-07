"use client";

import { type FormEvent, useEffect, useState } from "react";

import { PlainDateField } from "@/components/kit/plain-date-field";
import { validDay } from "@/lib/timeline";

type Period = { from: string; to: string };
type Experiment = { name: string; baseline: Period; trial: Period };
type Score = { day: string; index: number };
const KEY = "journal.lab.experiments.v1";

function validPeriod(period: Period | undefined): period is Period {
  return Boolean(period && validDay(period.from) && validDay(period.to) && period.from <= period.to);
}

function validExperiment(input: unknown): input is Experiment {
  if (!input || typeof input !== "object") return false;
  const row = input as Partial<Experiment>;
  return typeof row.name === "string" && row.name.trim().length > 0 && row.name.length <= 80 &&
    validPeriod(row.baseline) && validPeriod(row.trial) &&
    (row.baseline.to < row.trial.from || row.trial.to < row.baseline.from);
}

function describe(period: Period, scores: Score[]) {
  const points = scores.filter(({ day }) => day >= period.from && day <= period.to).map(({ index }) => index);
  const n = points.length;
  if (!n) return { n, mean: null, sd: null };
  const mean = points.reduce((sum, point) => sum + point, 0) / n;
  const sd = n > 1 ? Math.sqrt(points.reduce((sum, point) => sum + (point - mean) ** 2, 0) / (n - 1)) : null;
  return { n, mean, sd };
}

function Comparison({ row, scores }: { row: Experiment; scores: Score[] }) {
  const a = describe(row.baseline, scores);
  const b = describe(row.trial, scores);
  let outcome = "Each period needs at least seven days with a weather-adjusted reading.";
  if (a.n >= 7 && b.n >= 7 && a.mean != null && b.mean != null && a.sd != null && b.sd != null) {
    const delta = b.mean - a.mean;
    const margin = 2.5 * Math.sqrt(a.sd ** 2 / a.n + b.sd ** 2 / b.n);
    const change = 100 * Math.abs(delta) / a.mean;
    const effect = change < 0.1 ? "Average energy use was nearly the same" : `The trial averaged ${change.toFixed(1)}% ${delta < 0 ? "less" : "more"} energy per kilometre after weather adjustment`;
    outcome = `${effect}. ${Math.abs(delta) <= margin ? "This difference falls within the observed variation." : "This difference is larger than the estimated sampling variation in these records."}`;
  }
  return (
    <div className="grid gap-2">
      <dl className="grid gap-2 sm:grid-cols-2">
        {([{ label: "Baseline", period: row.baseline, summary: a }, { label: "Trial", period: row.trial, summary: b }]).map(({ label, period, summary }) => (
          <div key={label} className="rounded-lg bg-surface-2 p-3">
            <dt className="font-semibold">{label} · {period.from} to {period.to}</dt>
            <dd className="text-sm text-text-2">{summary.n} recorded {summary.n === 1 ? "day" : "days"}{summary.mean != null && ` · index ${summary.mean.toFixed(1)}`}{summary.sd != null && ` · spread ${summary.sd.toFixed(1)} points`}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm">{outcome}</p>
    </div>
  );
}

export function Experiments({ scores, today }: { scores: Score[]; today: string }) {
  const [items, setItems] = useState<Experiment[]>([]);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      if (Array.isArray(stored)) setItems(stored.filter(validExperiment).slice(0, 40));
    } catch { /* The form remains available when browser storage is unavailable. */ }
    setReady(true);
  }, []);
  const save = (next: Experiment[]) => {
    setItems(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); return true; } catch { return false; }
  };
  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const row = { name: value("name"), baseline: { from: value("baseline-from"), to: value("baseline-to") }, trial: { from: value("trial-from"), to: value("trial-to") } };
    if (!validExperiment(row) || row.baseline.to > today || row.trial.to > today) {
      setMessage("Choose two completed date ranges that do not overlap.");
      return;
    }
    const next = [row, ...items.filter((entry) => JSON.stringify(entry) !== JSON.stringify(row))].slice(0, 40);
    setMessage(save(next) ? "Experiment saved in this browser." : "Browser storage is unavailable. This experiment will last until you leave the page.");
    event.currentTarget.reset();
  }
  return (
    <section id="experiments" aria-labelledby="experiments-heading" className="scroll-mt-28 grid gap-3">
      <h2 id="experiments-heading" className="t-title-2">Experiments</h2>
      <p className="text-sm text-text-2">Compare two periods using the Energy page’s weather adjustment. Each day counts once. Spread is the standard deviation across days, and other differences such as traffic or route can still matter.</p>
      {!scores.length && <p className="text-sm text-text-2">The weather adjustment needs at least 20 eligible drives before comparisons are available.</p>}
      <form onSubmit={create} className="grid gap-3 rounded-xl border bg-surface-1 p-4">
        <label className="grid gap-1 text-sm">Experiment name<input name="name" required maxLength={80} placeholder="Chill mode" className="min-h-11 rounded-lg border bg-surface-2 px-3" /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          {["baseline", "trial"].map((period) => <fieldset key={period} className="grid min-w-0 gap-2 rounded-lg border p-3">
            <legend className="px-1 font-semibold capitalize">{period}</legend>
            {["From", "To"].map((end) => <PlainDateField key={end} label={end} name={`${period}-${end.toLowerCase()}`} today={today} required className="min-h-11 w-full min-w-0 rounded-lg border bg-surface-2 px-2" />)}
          </fieldset>)}
        </div>
        <button type="submit" disabled={!ready} className="min-h-11 justify-self-start rounded-lg border px-3 text-champagne">Save experiment</button>
        {message && <p role="status" className="text-sm text-text-2">{message}</p>}
      </form>
      {items.map((row, index) => (
        <article key={JSON.stringify(row)} className="grid gap-2 rounded-xl border bg-surface-1 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold [overflow-wrap:anywhere]">{row.name}</h3>
            <button type="button" onClick={() => { save(items.filter((_, i) => i !== index)); setMessage("Experiment removed from this browser."); }} className="min-h-11 rounded-lg border px-3 text-sm">Remove experiment</button>
          </div>
          <Comparison row={row} scores={scores} />
        </article>
      ))}
    </section>
  );
}
