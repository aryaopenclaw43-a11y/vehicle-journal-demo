import type { ComponentType, ReactNode } from "react";

import Link from "next/link";

import { ChevronRight } from "lucide-react";

import { cn } from "@/lib/cn";

import { TONE_TINT, type Tone } from "./gauges";

/**
 * Inset grouped list from iOS Settings: a card containing rows. Heading above, footer note under the group
 * (outside the card).
 */
export function List({
  heading,
  footer,
  children,
  className,
}: {
  heading?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      {heading && <h3 className="t-footnote mb-2 px-4 font-medium tracking-wide text-text-2 uppercase">{heading}</h3>}
      <div className="overflow-hidden rounded-[20px] border bg-surface-1 shadow-[var(--card-highlight)]">
        {children}
      </div>
      {footer && <p className="t-footnote mt-2 px-4 text-text-3">{footer}</p>}
    </section>
  );
}

type IconType = ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;

/** Icon in a 30 px rounded-8 tile tinted with the row's meaning colour at 14%. */
export function IconTile({
  icon: Icon,
  tone = "accent",
  className,
}: {
  icon: IconType;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span className={cn("grid size-[30px] shrink-0 place-items-center rounded-[8px]", TONE_TINT[tone], className)}>
      <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
    </span>
  );
}

/**
 * A row: optional icon tile, label, optional second line, and on the right a value plus chevron, a toggle,
 * a drop-down, or a button (pass them as `right`). Min height 44, or 52 with a second line.
 * Pass `href` or `onClick` to make the whole row tappable.
 */
export function Row({
  icon,
  tone,
  label,
  sub,
  value,
  right,
  href,
  onClick,
  chevron,
  selected,
  dataRow,
  wrap,
  className,
}: {
  icon?: IconType;
  tone?: Tone;
  label: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  right?: ReactNode;
  href?: string;
  onClick?: () => void;
  chevron?: boolean;
  selected?: boolean;
  /** Sets data-row, so a parent can tell which row an event came from. */
  dataRow?: string;
  /** Let the label and sub line wrap instead of ending in an ellipsis. */
  wrap?: boolean;
  className?: string;
}) {
  const interactive = Boolean(href) || onClick !== undefined;
  const showChevron = chevron ?? interactive;
  const cls = cn(
    "relative flex w-full items-center gap-3 px-4 py-2 text-left",
    sub ? "min-h-[52px]" : "min-h-11",
    // Separator inset 16 from the left, none after the last row.
    "after:absolute after:right-0 after:bottom-0 after:left-4 after:h-px after:bg-separator last:after:hidden",
    interactive && "press hover:bg-surface-2 active:bg-surface-3",
    selected &&
      "bg-surface-3 before:absolute before:top-2 before:bottom-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-champagne",
    className,
  );
  const body = (
    <>
      {icon && <IconTile icon={icon} tone={tone} />}
      <span className="min-w-0 flex-1">
        <span className={cn("t-body block", wrap ? "break-words" : "truncate")}>{label}</span>
        {sub && <span className={cn("t-subhead block text-text-2", wrap ? "break-words" : "truncate")}>{sub}</span>}
      </span>
      {value != null && <span className="t-body shrink-0 text-text-2 tabular-nums">{value}</span>}
      {right}
      {showChevron && <ChevronRight className="size-[18px] shrink-0 text-text-3" strokeWidth={1.75} aria-hidden />}
    </>
  );
  if (href)
    return (
      <Link href={href} className={cls} data-row={dataRow}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls} data-row={dataRow}>
        {body}
      </button>
    );
  return (
    <div className={cls} data-row={dataRow}>
      {body}
    </div>
  );
}
