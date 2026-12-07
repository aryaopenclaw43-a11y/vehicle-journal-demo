"use client";

import { type ReactNode, useState } from "react";

import Link from "next/link";

import { ChevronRight } from "lucide-react";
import { Popover } from "radix-ui";

import type { MathRow } from "@/components/edit/math";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/cn";

import { EditValueButton } from "./edit-sheet";
import { Sheet } from "./sheet";

export type ReceiptRow = MathRow & { edit?: { setting?: string; price?: string; value: unknown } };

/** "The numbers": the calculation behind a figure, one line per step, like a receipt. Settings are tappable rows. */
export function Receipt({ rows, className }: { rows: ReceiptRow[]; className?: string }) {
  return (
    <dl className={cn("t-subhead", className)}>
      {rows.map((r, i) => (
        <div
          key={i}
          className={cn(
            "flex items-baseline gap-2 border-b border-separator py-2",
            r.op === "=" && "border-b-0 border-t border-separator-strong font-semibold",
          )}
        >
          <dt className="min-w-0 flex-1">
            <span className="mr-2 inline-block w-3 text-text-3" aria-hidden={!r.op}>
              {r.op ?? ""}
            </span>
            {r.label}
            {r.note && <span className="t-footnote block pl-5 font-normal text-text-3">{r.note}</span>}
          </dt>
          <dd className="shrink-0 tabular-nums">
            {r.edit ? (
              <EditValueButton
                display={r.value}
                value={r.edit.value}
                {...(r.edit.setting ? { setting: r.edit.setting } : { price: r.edit.price as string })}
              />
            ) : (
              r.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function InfoBody({ title, children, graphic, math, changeHref, changeLabel, figureIds }: Omit<Props, "className">) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="t-headline">{title}</h3>
      {children && <div className="t-subhead text-text-2 [&>p+p]:mt-2">{children}</div>}
      {graphic && <div className="rounded-[12px] bg-surface-2 p-3">{graphic}</div>}
      {math && math.length > 0 && (
        <div>
          <p className="t-caption mb-1 text-text-3 uppercase tracking-wide">The numbers</p>
          <Receipt rows={math} />
        </div>
      )}
      {changeHref && (
        <Link
          href={changeHref}
          className="press -mx-2 flex min-h-11 items-center justify-between rounded-[12px] px-2 t-subhead font-semibold text-champagne hover:bg-champagne/10"
        >
          {changeLabel ?? "Change these numbers"}
          <ChevronRight className="size-[18px]" aria-hidden />
        </Link>
      )}
      {figureIds?.length ? (
        <Link href={`/figures?id=${figureIds.join(",")}`} className="press flex min-h-11 items-center gap-2 rounded-xl text-champagne hover:underline">
          Figure history <ChevronRight className="size-4" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

type Props = {
  title: string;
  /** One or two plain sentences, 40 words at most. */
  children?: ReactNode;
  /** A small graphic that shows the idea (split bar, stacked bar, mini line, ring). */
  graphic?: ReactNode;
  math?: ReceiptRow[];
  changeHref?: string;
  changeLabel?: string;
  figureIds?: readonly string[];
  className?: string;
};

/**
 * The "i" button. Glyph is a 22 px circle with a 1.5 px outline; the hit area is 44 px.
 * Desktop opens a 360 px popover that scales in from the button; a phone opens a bottom sheet.
 * Closes on outside tap, Escape or swipe down, and focus returns to the button.
 */
export function InfoButton({ className, ...body }: Props) {
  const [open, setOpen] = useState(false);
  const mobile = useIsMobile();
  const glyph = (
    <button
      type="button"
      aria-label={`About ${body.title}`}
      data-figure-ids={body.figureIds?.length ? body.figureIds.join(",") : undefined}
      onClick={mobile ? () => setOpen(true) : undefined}
      className={cn("group press grid size-11 shrink-0 place-items-center rounded-full", className)}
    >
      <span className="t-caption grid size-[22px] place-items-center rounded-full border-[1.5px] border-text-3 pb-px text-text-3 transition-colors group-hover:border-champagne group-hover:text-champagne group-active:border-champagne group-active:text-champagne group-aria-expanded:border-champagne group-aria-expanded:text-champagne">
        i
      </span>
    </button>
  );
  if (mobile)
    return (
      <>
        {glyph}
        <Sheet open={open} onOpenChange={setOpen} title={body.title} hideTitle>
          <InfoBody {...body} />
        </Sheet>
      </>
    );
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>{glyph}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={4}
          collisionPadding={16}
          className="material float-shadow z-50 max-h-[var(--radix-popover-content-available-height)] w-[360px] overflow-y-auto overscroll-contain max-w-[calc(100vw-32px)] origin-(--radix-popover-content-transform-origin) rounded-[20px] p-5 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-92 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95"
        >
          <InfoBody {...body} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
