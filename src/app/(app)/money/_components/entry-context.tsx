"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

import { Btn, TextField } from "@/components/kit";
import { Receipt } from "@/components/kit/info-button";
import { useIsMobile } from "@/hooks/use-mobile";
import { entryAmount, type EntryCheck, type EntryContextData, type EntryDraft, type EntryKind, type EntryReceipt, type EntryState, type EntryView } from "@/lib/entry-confidence";
import { useHideAmounts, usePrivacy } from "@/lib/motion-pref";
import { toast } from "@/lib/toast";
import { undoEntryReceipt } from "../../undo-actions";
import { loadEntryContext, previewEntry } from "../entry-context-actions";

function useEntryVisibility() {
  const hide = useHideAmounts();
  const privacy = usePrivacy();
  return { hidden: hide || privacy, privacy };
}

const addedLine = (added: string | null) => added ? `Added ${added}` : "Added date unknown";

function EntrySummary({ entry, kind, prominent = false }: { entry: EntryView; kind: EntryKind; prominent?: boolean }) {
  const { hidden, privacy } = useEntryVisibility();
  return (
    <>
      <p className="t-subhead break-words">
        <span className={prominent ? "t-title-2 figure" : "font-semibold tabular-nums"}>{entryAmount(kind, entry.amount, hidden)}</span>
        {" · "}{entry.label} · {entry.period}
        {entry.tips > 0 && <> · {entryAmount(kind, entry.tips, hidden)} tips</>}
      </p>
      <p className="t-footnote break-words text-text-2">
        {!privacy && entry.note && <>{entry.note} · </>}{addedLine(entry.added)}
      </p>
    </>
  );
}

export function EntryList({ recent, kind }: { recent: EntryView[]; kind: EntryKind }) {
  return recent.length ? (
    <ul className="divide-y divide-separator">
      {recent.map((entry) => (
        <li key={entry.key} className="min-w-0 py-2">
          <EntrySummary entry={entry} kind={kind} />
        </li>
      ))}
    </ul>
  ) : <p className="t-subhead text-text-2">No entries yet.</p>;
}

export function HomeLastEntry({ entry }: { entry: EntryView | null }) {
  const { hidden } = useEntryVisibility();
  return (
    <p className="t-footnote text-text-2" aria-live="polite">
      {entry
        ? <>Last added: {entryAmount("earnings", entry.amount, hidden)} Uber · {entry.period} · {addedLine(entry.added).replace(/^Added /, "added ")}</>
        : "No Uber earnings added yet."}
    </p>
  );
}

function EntryContext({
  data, failed, draft, onTemplate, onDay, onNavigate,
}: {
  data: EntryContextData | null; failed: boolean; draft: EntryDraft;
  onTemplate: (note: string) => void; onDay?: (day: string) => void; onNavigate: () => void;
}) {
  const { hidden, privacy } = useEntryVisibility();
  const mobile = useIsMobile();
  const [expanded, setExpanded] = useState<boolean>();
  const [templateUsed, setTemplateUsed] = useState(false);
  const recentOpen = expanded ?? !mobile;
  const last = data?.recent[0];
  const history = data?.history;
  return (
    <div className="space-y-4">
      {history && <p className="t-footnote text-text-2">
        {addedLine(history.added)}
        {history.edits > 0 && <> · {history.edits === 1 ? "changed once" : `changed ${history.edits} times`}, {history.changed}</>}
      </p>}
      <section aria-label="Last added" className="rounded-lg border border-separator bg-surface-1 px-4 py-3">
        <h3 className="t-label mb-1 text-text-2">Last added</h3>
        {last ? <EntrySummary entry={last} kind={draft.kind} prominent /> : (
          <p className="t-subhead text-text-2">{data ? "No entries yet." : failed ? "Couldn't load entry history." : "Looking up recent entries…"}</p>
        )}
        {last?.note && !privacy && (
          <Btn variant="plain" className="-ml-2 mt-1 px-2 text-sm" onClick={() => { onTemplate(last.note!); setTemplateUsed(true); }}>Use as template</Btn>
        )}
        <span className="sr-only" role="status">{templateUsed && !privacy ? "Note copied into the form." : ""}</span>
        {!!data?.recent.length && (
          <div className="mt-2 border-t border-separator">
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <button type="button" aria-expanded={recentOpen} onClick={() => setExpanded(!recentOpen)} className="press flex min-h-11 items-center gap-2 rounded-lg t-subhead font-semibold">
                {data.recent.length} recent <ChevronDown aria-hidden className={recentOpen ? "size-4 rotate-180" : "size-4"} />
              </button>
              <Btn asChild variant="plain" className="-mr-2 px-2 text-sm">
                <Link href={`/money/entries?kind=${draft.kind}`} onNavigate={onNavigate}>See all</Link>
              </Btn>
            </div>
            {recentOpen && <EntryList recent={data.recent} kind={draft.kind} />}
          </div>
        )}
      </section>
      {!!data?.days.length && onDay && (
        <section aria-label="Last 14 days">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2">
            <h3 className="t-label text-text-2">Last 14 days</h3>
            {data.days.some((day) => day.estimated) && <p className="t-caption text-text-2">≈ Range totals spread across days</p>}
          </div>
          <div className="grid grid-cols-7 gap-y-1 sm:gap-x-1">
            {data.days.map((day) => {
              const selected = day.day >= draft.start && day.day <= draft.end;
              const amount = day.amount == null ? null : entryAmount("earnings", day.amount, hidden);
              return (
                <button key={day.day} type="button" onClick={() => onDay(day.day)} aria-pressed={selected}
                  aria-label={`${day.label}, ${amount ? `${day.estimated ? "about " : ""}${hidden ? "amount hidden" : amount} entered` : "no earnings entered"}`}
                  className={`press flex min-h-12 min-w-0 flex-col items-center justify-center rounded-lg border text-center ${selected ? "border-champagne" : "border-transparent"} ${amount ? "bg-surface-2 text-foreground" : "text-text-3 hover:bg-surface-2"}`}>
                  <span className="t-footnote font-semibold">{day.number}</span>
                  <span className="max-w-full break-all text-[10px] leading-tight tabular-nums">{amount ? `${day.estimated ? "≈" : ""}${amount}` : "–"}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function SavedReceipt({ receipt, title }: { receipt: EntryReceipt; title: string }) {
  const { hidden } = useEntryVisibility();
  return (
    <div className="min-w-0 flex-1">
      <p className="t-headline">{title}</p>
      <Receipt rows={[
        { label: `${receipt.entry.label} · ${receipt.entry.period}`, value: entryAmount(receipt.kind, receipt.entry.amount, hidden) },
        ...(receipt.entry.tips ? [{ label: "Tips", value: entryAmount(receipt.kind, receipt.entry.tips, hidden) }] : []),
        ...(receipt.week ? [{ label: "This week so far", value: entryAmount("earnings", receipt.week.earned, hidden),
          note: receipt.week.goal != null && receipt.week.goal > 0 ? `of your ${entryAmount("earnings", receipt.week.goal, hidden)} goal` : undefined }] : []),
      ]} />
    </div>
  );
}

type Save = (state: EntryState, form: FormData) => Promise<EntryState>;

export function EntryForm({
  kind, start, end = start, entryKey, amountField = "amount", initialAmount, initialNote, save, label, onDone, onDay, children,
}: {
  kind: EntryKind; start: string; end?: string; entryKey?: number; amountField?: string; initialAmount?: number | null;
  initialNote?: string | null; save: Save; label: string; onDone: () => void;
  onDay?: (day: string) => void; children: ReactNode;
}) {
  const { hidden, privacy } = useEntryVisibility();
  const [data, setData] = useState<EntryContextData | null>(null);
  const [failed, setFailed] = useState(false);
  const [amount, setAmount] = useState<number | null>(initialAmount ?? null);
  const [preview, setPreview] = useState<{ signature: string; check: EntryCheck } | null>(null);
  const [note, setNote] = useState<string | undefined>();
  const form = useRef<HTMLFormElement>(null);
  const submitted = useRef("");
  const focusedWarning = useRef<HTMLParagraphElement>(null);
  const signature = JSON.stringify([kind, start, end, entryKey, amount]);
  const draft = { kind, start, end, amount, key: entryKey };
  const [state, run, pending] = useActionState(save, null);

  useEffect(() => {
    let active = true;
    loadEntryContext(kind, entryKey).then((result) => { if (active) setData(result); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [kind, entryKey]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      previewEntry({ kind, start, end, key: entryKey, amount }).then(
        (check) => { if (active) setPreview({ signature, check }); },
        () => { if (active) setPreview(null); },
      );
    }, 240);
    return () => { active = false; clearTimeout(timer); };
  }, [kind, start, end, entryKey, amount, signature]);

  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (state?.confirmation) focusedWarning.current?.focus();
    if (!state?.ok) return;
    const receipt = state.receipt;
    if (receipt) {
      const undoId = receipt.undoId;
      toast(() => <SavedReceipt receipt={receipt} title={state.message} />, {
        duration: 8000,
        className: "entry-receipt",
        action: undoId ? {
          label: "Undo",
          onClick: async () => {
            const result = await undoEntryReceipt(undoId);
            if (result.ok) toast.success(result.message);
            else toast.error(result.message);
          },
        } : undefined,
      });
    } else {
      toast.success(state.message);
    }
    done.current();
  }, [state]);

  const check = preview?.signature === signature ? preview.check : null;
  const duplicate = (submitted.current === signature ? state?.confirmation : null) ?? check?.duplicate;
  const format = (n: number) => entryAmount(kind, n, hidden);
  function submit(confirmed: boolean) {
    if (pending || !form.current?.reportValidity()) return;
    const values = new FormData(form.current);
    if (confirmed && duplicate) values.set("confirm", "1");
    submitted.current = signature;
    startTransition(() => run(values));
  }
  return (
    <form ref={form} action={run} onSubmit={(event) => { event.preventDefault(); submit(false); }}
      onChange={(event) => {
        if (!(event.target instanceof HTMLInputElement) || event.target.name !== amountField) return;
        const raw = String(event.target.value).replace(kind === "earnings" || kind === "expenses" ? /[$,\s]/g : /\s/g, "");
        const parsed = Number(raw);
        setAmount(raw && Number.isFinite(parsed) ? parsed : null);
      }}
      className="flex flex-col gap-4" data-entry-mask={hidden && kind !== "homeEnergy" ? "true" : undefined}>
      <EntryContext data={data} failed={failed} draft={draft} onTemplate={setNote} onDay={onDay} onNavigate={onDone} />
      {children}
      <TextField label="Note (optional)" name="note" maxLength={200} type={privacy ? "password" : "text"}
        autoComplete="off" value={note ?? initialNote ?? data?.history?.note ?? ""} onChange={(event) => setNote(event.target.value)} />
      <div aria-live="polite" className="empty:hidden">
        {check?.overlap && <p className="rounded-lg bg-info/10 px-3 py-2 t-footnote text-foreground">
          There is already {check.overlap.estimated ? "about " : ""}{format(check.overlap.prior)} {check.overlap.period}.
          {check.overlap.total != null && <> This would bring the total {check.overlap.period} to {check.overlap.estimated ? "about " : ""}{format(check.overlap.total)}.</>}
        </p>}
        {check?.unusual != null && amount != null && <p className="mt-2 rounded-lg bg-warn/12 px-3 py-2 t-footnote text-foreground">
          {format(amount)} is more than three times your largest entry of {format(check.unusual)}. Check the decimal point.
        </p>}
        {check?.dateWarning && <p className="mt-2 t-footnote text-text-2">{check.dateWarning}</p>}
        {duplicate && <p ref={focusedWarning} tabIndex={-1} className="rounded-lg border border-warn/40 bg-warn/12 px-3 py-2 t-subhead text-foreground">
          Possible duplicate. {format(duplicate.amount)} {duplicate.period} · {addedLine(duplicate.added)}.
          {kind === "placeRate" || kind === "landlordRate" ? " Save it again?" : " Add it again?"}
        </p>}
      </div>
      {state && !state.ok && !state.confirmation && <p role="alert" className="t-footnote text-bad">{state.message}</p>}
      <div className="flex flex-wrap gap-2">
        <Btn className="flex-1" onClick={onDone}>Cancel</Btn>
        {duplicate
          ? <Btn className="flex-1" variant="primary" disabled={pending} onClick={() => submit(true)}>Add anyway</Btn>
          : <Btn className="flex-1" variant="primary" type="submit" disabled={pending}>{label}</Btn>}
      </div>
    </form>
  );
}
