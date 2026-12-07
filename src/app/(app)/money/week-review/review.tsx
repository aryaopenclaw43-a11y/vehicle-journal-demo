"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { Btn, Card } from "@/components/kit";

import { changeWeek } from "./actions";

type Check = { title: string; lines: string[]; href: string; note?: string };

export function WeekReview({ week, end, checks, closed, available }: {
  week: string; end: string; checks: Check[]; closed: boolean; available: boolean;
}) {
  const [step, setStep] = useState(0);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const check = checks[step];
  return <Card title={check?.title ?? "Week summary"} subtitle={`${week} to ${end} · Step ${step + 1} of 5`}>
    <div className="grid gap-3">
      {closed && <p className="font-medium text-good">Week closed</p>}
      {check ? <>
        {check.note && <p className="text-sm text-text-2">{check.note}</p>}
        {check.lines.length ? <ul className="max-h-48 list-disc overflow-auto pl-6">{check.lines.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}</ul>
          : <p className="text-sm text-text-2">No items to review here.</p>}
        <Link href={check.href} className="inline-flex min-h-11 items-center text-champagne underline">Open {check.title.toLowerCase()}</Link>
      </> : <>
        <dl className="grid gap-2">{checks.map(({ title, lines }) => <div key={title} className="flex justify-between gap-2"><dt>{title}</dt><dd>{lines.length}</dd></div>)}</dl>
        <p className="text-sm text-text-2">Closing adds a seal in the Ledger. You can still edit entries and reopen the week.</p>
      </>}
      <div className="flex flex-wrap gap-2">
        <Btn disabled={step === 0} onClick={() => setStep(step - 1)}>Back</Btn>
        {check ? <Btn variant="primary" onClick={() => setStep(step + 1)}>Next</Btn> :
          <Btn variant="primary" disabled={pending || !available} onClick={() => {
            setMessage("");
            startTransition(async () => {
              setMessage(await changeWeek(week, !closed) ? (closed ? "Week reopened." : "Week closed.") : "The week could not be saved. Try again.");
            });
          }}>{closed ? "Reopen week" : "Close week"}</Btn>}
      </div>
      <p role="status" className="text-sm text-text-2">{available ? message : "Week closure is unavailable until the Journal database is updated."}</p>
    </div>
  </Card>;
}
