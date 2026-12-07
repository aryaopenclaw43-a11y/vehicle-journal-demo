"use client";

import { type ReactNode, useActionState, useEffect, useId, useRef, useState } from "react";

import { ChevronRight } from "lucide-react";
import { toast } from "@/lib/toast";

import { saveOneSetting, savePriceNow } from "@/app/(app)/settings/actions";
import { cn } from "@/lib/cn";
import { FIELDS, fieldInputValue, PRICE_KINDS } from "@/lib/settings-schema";

import { Btn } from "./button";
import { DatePicker, FIELD_BOX } from "./fields";
import { SelectMenu } from "./menu";
import { Sheet } from "./sheet";

type Target = { setting: string; price?: never } | { price: string; setting?: never };
type Props = Target & { open: boolean; onOpenChange: (o: boolean) => void; value: unknown; onSaved?: () => void };

function labelOf(t: Target) {
  if (t.setting) return FIELDS.get(t.setting)?.label ?? "Value";
  return PRICE_KINDS.find((k) => k.kind === t.price)?.label ?? "Price";
}

function EditForm({ value, onDone, onDirty, ...t }: Target & { value: unknown; onDone: (saved: boolean) => void; onDirty: (dirty: boolean) => void }) {
  const [state, action, pending] = useActionState(t.setting ? saveOneSetting : savePriceNow, null);
  const field = t.setting ? FIELDS.get(t.setting) : undefined;
  const priceMeta = t.price ? PRICE_KINDS.find((k) => k.kind === t.price) : undefined;
  const initial = field ? fieldInputValue(field, value) : value == null ? "" : String(value);
  const [text, setText] = useState(initial);
  const [range, setRange] = useState<[string, string]>(() => {
    const m = /^(\d{2}:\d{2})-(\d{2}:\d{2})$/.exec(initial);
    return m ? [m[1], m[2]] : ["07:00", "09:00"];
  });
  const draft = field?.kind === "timeRange" ? range.join("-") : text;
  useEffect(() => { onDirty(draft !== initial); }, [draft, initial, onDirty]);
  const unit = field && "unit" in field ? field.unit : priceMeta?.unit;
  const label = labelOf(t);
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const error = state && !state.ok ? state.message : null;
  const hint = field?.kind === "number" ? `Range ${field.min.toLocaleString("en-CA")} to ${field.max.toLocaleString("en-CA")}${unit ? ` ${unit}` : ""}. Step ${field.step ?? "1"}.` : null;
  const description = [error ? id + "-error" : "", field?.help || priceMeta ? id + "-help" : "", hint ? id + "-range" : ""].filter(Boolean).join(" ") || undefined;

  useEffect(() => {
    if (state?.ok) {
      toast.success("Saved");
      onDone(true);
    }
  }, [state, onDone]);
  useEffect(() => {
    if (error) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [error]);

  const help =
    field?.help ??
    (priceMeta
      ? "Corrects the price now in use. To record a change from a later date, add a price in Settings."
      : undefined);

  return (
    <form ref={form} action={action} aria-describedby={description} className="flex flex-col gap-4">
      {t.setting ? (
        <input type="hidden" name="key" value={t.setting} />
      ) : (
        <input type="hidden" name="kind" value={t.price} />
      )}
      {field?.kind === "choice" ? (
        <SelectMenu
          name="value"
          label={label}
          value={text}
          onChange={setText}
          options={field.options}
          className="w-full"
        />
      ) : field?.kind === "date" ? (
        <DatePicker label={label} name="value" value={text} onChange={setText} />
      ) : field?.kind === "timeRange" ? (
        <>
          <input type="hidden" name="value" value={`${range[0]}-${range[1]}`} />
          <div className="grid grid-cols-2 gap-3">
            {(["From", "To"] as const).map((l, i) => (
              <label key={l} className="flex flex-col gap-1.5 t-subhead text-text-2">
                {l}
                <input
                  type="time"
                  aria-label={`${label} · ${l}`}
                  aria-describedby={description}
                  aria-invalid={error ? true : undefined}
                  value={range[i]}
                  onChange={(e) => setRange(i ? [range[0], e.target.value] : [e.target.value, range[1]])}
                  className={cn(FIELD_BOX, "tabular-nums")}
                />
              </label>
            ))}
          </div>
        </>
      ) : (
        <div className="flex items-baseline gap-2">
          <input
            name="value"
            aria-describedby={description}
            aria-invalid={error ? true : undefined}
            aria-label={unit ? `${label} (${unit})` : label}
            // biome-ignore lint/a11y/noAutofocus: the sheet opens for this one field, so focus goes straight to it
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            inputMode={field?.kind === "number" || priceMeta ? "decimal" : undefined}
            className={cn(FIELD_BOX, "t-title-1 min-h-14 flex-1 tabular-nums")}
          />
          {unit && <span className="t-headline text-text-2">{unit}</span>}
        </div>
      )}
      {error && <p role="alert" id={id + "-error"} className="t-footnote text-bad">{error}</p>}
      {help && <p id={id + "-help"} className="t-footnote text-text-3">{help}</p>}
      {hint && <p id={id + "-range"} className="t-footnote text-text-3">{hint}</p>}
      <div className="flex gap-2">
        <Btn className="flex-1" onClick={() => onDone(false)}>
          Cancel
        </Btn>
        <Btn type="submit" variant="primary" className="flex-1" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Btn>
      </div>
    </form>
  );
}

/**
 * Replaces the inline pencil editor. Phone: bottom sheet. Desktop: small dialog.
 * One large input, unit beside it, help text, Cancel and Save. Enter saves, Escape cancels.
 * Uses the existing server actions (saveOneSetting, savePriceNow) unchanged.
 */
export function EditSheet({ open, onOpenChange, value, onSaved, ...t }: Props) {
  const [dirty, setDirty] = useState(false);
  const [confirm, setConfirm] = useState(false);
  function close() {
    setDirty(false);
    setConfirm(false);
    onOpenChange(false);
  }
  function requestClose() {
    if (dirty) setConfirm(true);
    else close();
  }
  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) requestClose(); }} title={labelOf(t as Target)}>
      {open && (
        <EditForm
          {...(t as Target)}
          value={value}
          onDirty={setDirty}
          onDone={(saved) => {
            if (saved) { close(); onSaved?.(); }
            else requestClose();
          }}
        />
      )}
      {confirm && <div role="alert" className="mt-3 grid gap-2 rounded-xl border border-warn/40 p-3">
        <p className="text-sm">Discard your unsaved change?</p>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => setConfirm(false)}>Continue editing</Btn>
          <Btn onClick={close}>Discard change</Btn>
        </div>
      </div>}
    </Sheet>
  );
}

/** A value that opens the edit sheet when tapped. After saving, the number flashes champagne for 600 ms. */
export function EditValueButton({
  display,
  value,
  className,
  ...t
}: Target & { display: ReactNode; value: unknown; className?: string }) {
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(false), 700);
    return () => clearTimeout(id);
  }, [flash]);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Edit ${labelOf(t as Target)}`}
        className={cn(
          "press -my-2 inline-flex min-h-11 items-center gap-1 rounded-[10px] px-1 tabular-nums",
          className,
        )}
      >
        <span className={cn(flash && "flash")}>{display}</span>
        <ChevronRight className="size-4 text-text-3" strokeWidth={1.75} aria-hidden />
      </button>
      <EditSheet {...(t as Target)} open={open} onOpenChange={setOpen} value={value} onSaved={() => setFlash(true)} />
    </>
  );
}
