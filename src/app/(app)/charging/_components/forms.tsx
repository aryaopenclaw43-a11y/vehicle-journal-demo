"use client";

import { useState, useTransition } from "react";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { usePrivacy } from "@/lib/motion-pref";

import { Btn, DatePicker, List, NumberField, Row, RowMenu, SelectMenu, Sheet } from "@/components/kit";
import { EntryForm } from "../../money/_components/entry-context";

import {
  deleteHomeEnergy,
  saveChargeCost,
  saveHomeEnergy,
  saveLandlordRate,
  savePlaceRate,
} from "../actions";

/** "< November 2026 >": the label opens a menu of every month that has data. Replaces the row of pills. */
export function MonthStepper({ months, current }: { months: { value: string; label: string }[]; current: string }) {
  const router = useRouter();
  const i = months.findIndex((m) => m.value === current);
  const older = months[i + (months[0]?.value > (months[1]?.value ?? "") ? 1 : -1)];
  const newer = months[i + (months[0]?.value > (months[1]?.value ?? "") ? -1 : 1)];
  const go = (m: string) => router.push(`/charging?month=${m}`, { scroll: false });
  const step = "press grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-text-2 hover:bg-surface-3 disabled:opacity-40";
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label="Previous month" disabled={!older} onClick={() => older && go(older.value)} className={step}>
        <ChevronLeft className="size-[22px]" strokeWidth={1.75} aria-hidden />
      </button>
      <SelectMenu label="Month" value={current} onChange={go} options={months} align="center" className="min-w-44 justify-center" />
      <button type="button" aria-label="Next month" disabled={!newer} onClick={() => newer && go(newer.value)} className={step}>
        <ChevronRight className="size-[22px]" strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  );
}

/** The landlord price as a row; tapping opens a sheet with "New price" and "Starting". */
export function LandlordRateRow({ current, display, note, defaultFrom }: { current: number | null; display: string; note?: string; defaultFrom: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Row label="Landlord price" sub={note} value={display} onClick={() => setOpen(true)} />
      <Sheet open={open} onOpenChange={setOpen} title="Landlord price">
        {open && <LandlordFields current={current} defaultFrom={defaultFrom} onDone={() => setOpen(false)} />}
      </Sheet>
    </>
  );
}
function LandlordFields({ current, defaultFrom, onDone }: { current: number | null; defaultFrom: string; onDone: () => void }) {
  const [from, setFrom] = useState(defaultFrom);
  return (
    <EntryForm kind="landlordRate" start={from} amountField="rate" initialAmount={current} save={saveLandlordRate} label="Save price" onDone={onDone}>
      <NumberField label="New price" unit="$ per kWh" name="rate" defaultValue={current ?? ""} required />
      <DatePicker label="Starting" name="from" value={from} onChange={setFrom} />
    </EntryForm>
  );
}

/** "Add home charging from the Tesla app": a button that opens a sheet. */
export function AddHomeEnergy({ defaultFrom, defaultTo, ariaLabel }: { defaultFrom: string; defaultTo: string; ariaLabel?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Btn aria-label={ariaLabel} onClick={() => setOpen(true)}>
        <Plus aria-hidden />
        Add home charging
      </Btn>
      <Sheet open={open} onOpenChange={setOpen} title="Add home charging">
        {open && <HomeEnergyFields defaultFrom={defaultFrom} defaultTo={defaultTo} onDone={() => setOpen(false)} />}
      </Sheet>
    </>
  );
}
function HomeEnergyFields({ defaultFrom, defaultTo, onDone }: { defaultFrom: string; defaultTo: string; onDone: () => void }) {
  const [a, setA] = useState(defaultFrom);
  const [b, setB] = useState(defaultTo);
  return (
    <EntryForm kind="homeEnergy" start={a} end={b} amountField="kwh" save={saveHomeEnergy} label="Add to bill" onDone={onDone}>
      <p className="t-footnote text-text-2">For days TeslaMate missed. Use the home kWh from the Tesla app's charge stats. It goes into this bill at the landlord price.</p>
      <div className="grid grid-cols-2 gap-3">
        <DatePicker label="From" name="start" value={a} onChange={setA} />
        <DatePicker label="To" name="end" value={b} onChange={setB} />
      </div>
      <NumberField label="Home charging" unit="kWh" name="kwh" required />
    </EntryForm>
  );
}

/** Row for a hand-entered home charge, with a "…" menu to delete it. */
export function ManualRow({ id, label, sub, value, warn }: { id: number; label: string; sub: React.ReactNode; value: string; warn?: string }) {
  const [, start] = useTransition();
  const remove = () =>
    start(async () => {
      const fd = new FormData();
      fd.set("id", String(id));
      const r = await deleteHomeEnergy(null, fd);
      if (r?.ok) toast.success("Removed");
      else toast.error(r?.message ?? "Couldn't remove it.");
    });
  return (
    <Row
      label={label}
      sub={
        <>
          {sub}
          {warn && <span className="block whitespace-normal text-warn">{warn}</span>}
        </>
      }
      value={value}
      right={<RowMenu label={`${value} entry`} onDelete={remove} />}
      className="pr-1"
    />
  );
}

/** A charge away from home: tap the row to enter what you paid, or a price per kWh for the place. */
export function AwayRow({
  chargeId,
  day,
  addressId,
  place,
  label,
  sub,
  privateSub,
  value,
  currentCost,
  currentRate,
}: {
  chargeId: number;
  day: string;
  addressId: number | null;
  place: string;
  label: string;
  sub: string;
  privateSub: string;
  value: string;
  currentCost: number | null;
  currentRate: number | null;
}) {
  const [open, setOpen] = useState(false);
  const privacy = usePrivacy();
  return (
    <>
      <Row label={label} sub={privacy ? privateSub : sub} value={value} onClick={() => setOpen(true)} />
      <Sheet open={open} onOpenChange={setOpen} title="What this charge cost">
        {open && (
          <div className="flex flex-col gap-6">
            <CostForm chargeId={chargeId} day={day} current={currentCost} onDone={() => setOpen(false)} />
            {addressId != null && <div className="border-t border-separator pt-4">
              <RateForm addressId={addressId} place={place} current={currentRate} onDone={() => setOpen(false)} />
            </div>}
          </div>
        )}
      </Sheet>
    </>
  );
}

export function LandlordPriceNote({ note }: { note: string }) {
  const privacy = usePrivacy();
  return privacy ? null : <span>Now: {note}</span>;
}
function CostForm({ chargeId, day, current, onDone }: { chargeId: number; day: string; current: number | null; onDone: () => void }) {
  return (
    <EntryForm kind="chargeCost" start={day} entryKey={chargeId} amountField="cost" initialAmount={current} save={saveChargeCost} label="Save cost" onDone={onDone}>
      <input type="hidden" name="chargeId" value={chargeId} />
      <NumberField label="Paid for this charge" unit="$" name="cost" defaultValue={current ?? ""} />
    </EntryForm>
  );
}
function RateForm({ addressId, place, current, onDone }: { addressId: number; place: string; current: number | null; onDone: () => void }) {
  const privacy = usePrivacy();
  return (
    <EntryForm kind="placeRate" start="" entryKey={addressId} amountField="rate" initialAmount={current} save={savePlaceRate} label="Save rate" onDone={onDone}>
      <input type="hidden" name="addressId" value={addressId} />
      <NumberField label={privacy ? "Place price per kWh" : `Price per kWh at ${place}`} unit="$/kWh" name="rate" defaultValue={current ?? ""} />
    </EntryForm>
  );
}

export { List };
