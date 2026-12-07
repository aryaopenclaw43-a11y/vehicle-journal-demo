"use client";

import { type ComponentProps, type ReactNode, useId, useState } from "react";

import { CalendarDays } from "lucide-react";
import { Popover } from "radix-ui";

import { Calendar } from "@/components/ui/calendar";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/cn";

import { Sheet } from "./sheet";

export const FIELD_BOX =
  "min-h-11 w-full rounded-[12px] border-0 bg-surface-2 px-3.5 t-body text-foreground outline-none placeholder:text-text-3 focus:ring-2 focus:ring-champagne disabled:opacity-40";

/** Label above (subhead), control, then help or error text under it. */
export function Field({
  label,
  help,
  error,
  htmlFor,
  children,
  className,
}: {
  label: string;
  help?: ReactNode;
  error?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="t-subhead text-text-2">
        {label}
      </label>
      {children}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-hint` : undefined} role="alert" className="t-footnote text-bad">
          {error}
        </p>
      ) : (
        help && <p id={htmlFor ? `${htmlFor}-hint` : undefined} className="t-footnote text-text-3">{help}</p>
      )}
    </div>
  );
}

export function TextField({
  label,
  help,
  error,
  className,
  ...props
}: ComponentProps<"input"> & { label: string; help?: ReactNode; error?: ReactNode }) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  const description = [props["aria-describedby"], help || error ? `${id}-hint` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <Field label={label} help={help} error={error} htmlFor={id} className={className}>
      <input className={FIELD_BOX} {...props} id={id} aria-describedby={description} aria-invalid={error ? true : props["aria-invalid"]} />
    </Field>
  );
}

/** Number field with the unit beside the value. Numeric keyboard on phones. */
export function NumberField({
  label,
  unit,
  help,
  error,
  className,
  ...props
}: Omit<ComponentProps<"input">, "type"> & { label: string; unit?: string; help?: ReactNode; error?: ReactNode }) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  const description = [props["aria-describedby"], help || error ? `${id}-hint` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <Field label={label} help={help} error={error} htmlFor={id} className={className}>
      <div className="relative">
        <input inputMode="decimal" className={cn(FIELD_BOX, "tabular-nums", unit && "pr-12")} {...props} id={id}
          aria-describedby={[description, unit ? `${id}-unit` : ""].filter(Boolean).join(" ") || undefined} aria-invalid={error ? true : props["aria-invalid"]} />
        {unit && (
          <span id={`${id}-unit`} className="t-subhead pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-text-2">
            {unit}
          </span>
        )}
      </div>
    </Field>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parseISO(s: string): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
}
function toISO(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/** "13 Nov 2026" from an ISO date string. Pure string maths, no time zone involved. */
export function shortDate(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : iso;
}

/**
 * Date picker: a field that opens the Calendar in a popover (sheet on a phone). Replaces native date inputs.
 * Submits "YYYY-MM-DD" under `name`, so server actions need no change.
 */
export function DatePicker({
  label,
  name,
  value,
  onChange,
  min,
  max,
  help,
  className,
}: {
  label: string;
  name?: string;
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  help?: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const mobile = useIsMobile();
  const id = useId();
  const sel = parseISO(value);
  const cal = (
    <Calendar
      mode="single"
      selected={sel}
      defaultMonth={sel}
      disabled={[
        ...(min && parseISO(min) ? [{ before: parseISO(min) as Date }] : []),
        ...(max && parseISO(max) ? [{ after: parseISO(max) as Date }] : []),
      ]}
      onSelect={(d) => {
        if (d) {
          onChange(toISO(d));
          setOpen(false);
        }
      }}
      className="mx-auto [--cell-size:--spacing(11)]"
    />
  );
  const trigger = (
    <button
      id={id}
      type="button"
      onClick={() => mobile && setOpen(true)}
      className={cn(FIELD_BOX, "press flex items-center justify-between text-left")}
    >
      <span className={cn(!value && "text-text-3")}>{value ? shortDate(value) : "Pick a date"}</span>
      <CalendarDays className="size-[18px] text-text-2" strokeWidth={1.75} aria-hidden />
    </button>
  );
  return (
    <Field label={label} help={help} htmlFor={id} className={className}>
      {name && <input type="hidden" name={name} value={value} />}
      {mobile ? (
        <>
          {trigger}
          <Sheet open={open} onOpenChange={setOpen} title={label}>
            {cal}
          </Sheet>
        </>
      ) : (
        <Popover.Root open={open} onOpenChange={setOpen}>
          <Popover.Trigger asChild>{trigger}</Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="start"
              sideOffset={6}
              className="material float-shadow z-50 origin-(--radix-popover-content-transform-origin) rounded-[20px] p-2 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
            >
              {cal}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
    </Field>
  );
}
