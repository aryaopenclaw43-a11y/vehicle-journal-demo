"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";

import Link from "next/link";

import { Play, Square, Upload } from "lucide-react";
import { toast } from "@/lib/toast";

import { Btn, Disclosure, InfoButton, NumberField, RowMenu, SelectMenu, Sheet } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { List, Row } from "@/components/kit/list";

import { deleteShift, endShift, previewImport, runImport, savePaidKm, startShift } from "../actions";

const elapsed = (ms: number) => {
  const m = Math.max(0, Math.floor(ms / 60_000));
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
};

/** Item 44: start and end a shift. Drives inside a shift are tagged Uber. */
export function ShiftTimer({ openSince }: { openSince: string | null }) {
  const [pending, start] = useTransition();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!openSince) return;
    const t = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(t);
  }, [openSince]);
  return (
    <Card
      title="Shift"
      info={
        <InfoButton title="Shift timer">
          <p>Press Start shift when you go online and End shift when you stop. Drives inside a shift are tagged Uber automatically, unless you tagged them yourself.</p>
          <p>If you forget, the shift ends by itself once the car has been parked at home for 30 minutes.</p>
        </InfoButton>
      }
    >
      <p className="t-title-1 figure mb-3">{openSince ? elapsed(now - new Date(openSince).getTime()) : "Not running"}</p>
      <Btn
        variant={openSince ? "secondary" : "primary"}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = openSince ? await endShift() : await startShift();
            if (r.ok) toast.success(r.message);
            else toast.error(r.message);
          })
        }
      >
        {openSince ? <Square aria-hidden /> : <Play aria-hidden />}
        {openSince ? "End shift" : "Start shift"}
      </Btn>
      <Btn asChild variant="plain" className="mt-2">
        <Link href="/trips/shift">Open the shift screen</Link>
      </Btn>
    </Card>
  );
}

type ShiftRow = { id: number; when: string; hours: string; km: number; paidKm: number | null; dead: number | null };

/** Item 45: dead km. Start simple: type the paid km for each shift. */
export function DeadKm({ rows }: { rows: ShiftRow[] }) {
  const [edit, setEdit] = useState<ShiftRow | null>(null);
  const [, start] = useTransition();
  return (
    <Card
      title="Dead km"
      subtitle="Km driven in a shift that were not paid"
      info={
        <InfoButton title="Dead km">
          <p>Dead km are the km driven inside a shift minus the km you mark as paid (the km with a passenger). Tap a shift and type its paid km, from the Uber app or a statement.</p>
        </InfoButton>
      }
    >
      {rows.length === 0 ? (
        <p className="t-subhead text-text-2">No shifts yet. Start a shift to begin counting.</p>
      ) : (
        <List className="[&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent">
          {rows.map((r) => (
            <Row
              key={r.id}
              label={r.when}
              sub={`${r.hours} · ${r.km.toFixed(1)} km driven${r.paidKm != null ? ` · ${r.paidKm} km paid` : ""}`}
              value={r.dead != null ? `${r.dead.toFixed(1)} km dead` : "Enter paid km"}
              onClick={() => setEdit(r)}
              right={
                <RowMenu
                  label={`shift ${r.when}`}
                  onDelete={() =>
                    start(async () => {
                      const res = await deleteShift(r.id);
                      if (res.ok) toast.success("Removed");
                      else toast.error(res.message);
                    })
                  }
                />
              }
            />
          ))}
        </List>
      )}
      <Sheet open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title="Paid km">
        {edit && <PaidForm row={edit} onDone={() => setEdit(null)} />}
      </Sheet>
    </Card>
  );
}

function PaidForm({ row, onDone }: { row: ShiftRow; onDone: () => void }) {
  const [state, action, pending] = useActionState(savePaidKm, null);
  useEffect(() => {
    if (state?.ok) {
      toast.success("Saved");
      onDone();
    }
  }, [state, onDone]);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={row.id} />
      <p className="t-footnote text-text-2">
        {row.when}: {row.km.toFixed(1)} km driven in this shift.
      </p>
      <NumberField label="Paid km" unit="km" name="paid_km" defaultValue={row.paidKm ?? ""} />
      {state && !state.ok && (
        <p role="alert" className="t-footnote text-bad">
          {state.message}
        </p>
      )}
      <div className="flex gap-2">
        <Btn className="flex-1" onClick={onDone}>
          Cancel
        </Btn>
        <Btn type="submit" variant="primary" className="flex-1" disabled={pending}>
          Save
        </Btn>
      </div>
    </form>
  );
}

// ---------- item 47: statement import ----------

/** A small CSV reader: quoted cells, commas and line breaks inside quotes. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  const t = text.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

const FORMATS = [
  { value: "iso", label: "2026-11-14" },
  { value: "mdy", label: "11/14/2026 (month first)" },
  { value: "dmy", label: "14/11/2026 (day first)" },
];
function toIso(v: string, f: string): string | null {
  const s = v.trim().slice(0, 10);
  let m: RegExpExecArray | null;
  if (f === "iso") return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v.trim().split(" ")[0]);
  if (!m) return null;
  const [a, b, y] = [Number(m[1]), Number(m[2]), m[3]];
  const [mo, d] = f === "mdy" ? [a, b] : [b, a];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
const money = (v: string) => {
  const n = Number(v.replace(/[$,\s]/g, "").replace(/^\((.*)\)$/, "-$1"));
  return Number.isFinite(n) ? n : null;
};

/**
 * Upload Uber's weekly statement as CSV. Nothing is guessed: you tell it which column is the date, the amount and the tips,
 * and what the date looks like. It shows how many rows are new, skips rows already imported, then saves.
 */
export function StatementImport() {
  const [rows, setRows] = useState<string[][] | null>(null);
  const [name, setName] = useState("");
  const [map, setMap] = useState({ date: "", amount: "", tips: "", desc: "", fmt: "" });
  const [info, setInfo] = useState<{ total: number; fresh: number; duplicates: number; bad: number } | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const head = rows?.[0] ?? [];
  const opts = [{ value: "", label: "Choose a column" }, ...head.map((h, i) => ({ value: String(i), label: h.trim() || `Column ${i + 1}` }))];
  const none = [{ value: "", label: "None" }, ...opts.slice(1)];
  const ready = map.date !== "" && map.amount !== "" && map.fmt !== "";

  function build() {
    const out: { date: string; amount: number; tips: number; key: string }[] = [];
    let bad = 0;
    for (const r of (rows ?? []).slice(1)) {
      const date = toIso(r[Number(map.date)] ?? "", map.fmt);
      const amount = money(r[Number(map.amount)] ?? "");
      const tips = map.tips === "" ? 0 : money(r[Number(map.tips)] ?? "") ?? 0;
      if (!date || amount == null || amount < 0) {
        bad++;
        continue;
      }
      out.push({ date, amount, tips, key: map.desc === "" ? "" : (r[Number(map.desc)] ?? "") });
    }
    return { out, bad };
  }

  return (
    <Card
      title="Import a statement"
      subtitle="Uber's weekly statement as a CSV file"
      info={
        <InfoButton title="Statement import">
          <p>Choose the file, then tell the app which column is the date, the amount and the tips. Nothing is guessed. It shows how many rows are new before saving, and rows imported before are skipped, so importing the same file twice adds nothing.</p>
          <p>PDF statements are not supported.</p>
        </InfoButton>
      }
    >
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        aria-label="Statement file"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setName(f.name);
          setRows(parseCsv(await f.text()));
          setInfo(null);
          setMap({ date: "", amount: "", tips: "", desc: "", fmt: "" });
        }}
      />
      <Btn onClick={() => input.current?.click()}>
        <Upload aria-hidden />
        {rows ? `Chosen: ${name}` : "Choose a CSV file"}
      </Btn>
      {rows && rows.length > 1 && (
        <div className="mt-4 flex flex-col gap-3">
          {[
            { k: "date", label: "Date column", o: opts },
            { k: "amount", label: "Amount column", o: opts },
            { k: "tips", label: "Tips column (optional)", o: none },
            { k: "desc", label: "Column that tells trips apart (optional)", o: none },
          ].map((f) => (
            <div key={f.k} className="flex flex-col gap-1.5">
              <span className="t-subhead text-text-2">{f.label}</span>
              <SelectMenu label={f.label} value={map[f.k as keyof typeof map]} onChange={(v) => (setMap({ ...map, [f.k]: v }), setInfo(null))} options={f.o} className="w-full" />
            </div>
          ))}
          <div className="flex flex-col gap-1.5">
            <span className="t-subhead text-text-2">What a date looks like</span>
            <SelectMenu label="Date format" value={map.fmt} onChange={(v) => (setMap({ ...map, fmt: v }), setInfo(null))} options={[{ value: "", label: "Choose a format" }, ...FORMATS]} className="w-full" />
          </div>
          <p className="t-footnote text-text-3">First row of the file: {head.join(" | ")}</p>
          <div className="flex flex-wrap gap-2">
            <Btn
              disabled={!ready || pending}
              onClick={() =>
                start(async () => {
                  const { out, bad } = build();
                  const r = await previewImport(out);
                  setInfo({ ...r, bad });
                })
              }
            >
              Preview
            </Btn>
            <Btn
              variant="primary"
              disabled={!ready || pending || !info || info.fresh === 0}
              onClick={() =>
                start(async () => {
                  const r = await runImport(build().out);
                  if (r.ok) {
                    toast.success(r.message);
                    setRows(null);
                    setInfo(null);
                  } else toast.error(r.message);
                })
              }
            >
              Import {info ? `${info.fresh} new` : ""}
            </Btn>
          </div>
          {info && (
            <p className="t-subhead" aria-live="polite">
              {info.total} rows read: {info.fresh} new, {info.duplicates} already imported{info.bad ? `, ${info.bad} skipped because the date or amount could not be read` : ""}.
            </p>
          )}
          <Disclosure label="Show the first rows">
            <table className="t-footnote w-full">
              <tbody>
                {rows.slice(0, 6).map((r, i) => (
                  <tr key={i} className="border-b border-separator">
                    {r.slice(0, 6).map((c, j) => (
                      <td key={j} className="py-1 pr-2">
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Disclosure>
        </div>
      )}
    </Card>
  );
}
