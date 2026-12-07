import type { ReactNode } from "react";

import Link from "next/link";

import { ChevronRight } from "lucide-react";

import { cn } from "@/lib/cn";

import { TONE_TINT, type Tone } from "./gauges";

type CardProps = {
  /** plain: radius 20, padding 20. hero: radius 28, padding 28. tinted: 14% tint for alert rows. */
  variant?: "plain" | "hero" | "tinted";
  tone?: Tone;
  title?: ReactNode;
  subtitle?: ReactNode;
  /** An <InfoButton /> for the header's right side. */
  info?: ReactNode;
  /** Makes the whole card a link and shows a chevron. */
  href?: string;
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
};

/**
 * Card: header row (title in headline, subtitle in footnote, optional "i" and chevron), body, optional footer.
 * Resting cards have no drop shadow: background surface-1, 1 px separator border, top highlight.
 */
export function Card({
  variant = "plain",
  tone = "warn",
  title,
  subtitle,
  info,
  href,
  footer,
  children,
  className,
}: CardProps) {
  const hasHeader = title || subtitle || info || href;
  return (
    <section
      data-focus-card=""
      className={cn(
        "fx relative border text-card-foreground shadow-[var(--card-highlight)]",
        variant === "hero" ? "rounded-[28px] p-5 md:p-7" : "rounded-[20px] p-4 md:p-5",
        variant === "tinted" ? cn(TONE_TINT[tone].split(" ")[0], "border-transparent") : "bg-surface-1",
        href && "press lift hover:bg-surface-2",
        className,
      )}
    >
      <span className="card-weather" aria-hidden="true" />
      {hasHeader && (
        <header className={cn("flex items-start gap-2", children && "mb-3")}>
          <div className="min-w-0 flex-1">
            {title && (
              <h2 className="t-headline">
                {href ? (
                  <Link href={href} className="-my-[11px] inline-flex min-h-11 min-w-11 items-center after:absolute after:inset-0 after:rounded-[inherit] after:content-['']">
                    {title}
                  </Link>
                ) : (
                  title
                )}
              </h2>
            )}
            {subtitle && <p className="t-footnote text-text-2">{subtitle}</p>}
          </div>
          {info && <div className="relative z-10 -mt-2 -mr-2 sm:-mt-2.5">{info}</div>}
          {href && <ChevronRight className="chev mt-0.5 size-[18px] shrink-0 text-text-3" strokeWidth={1.75} aria-hidden />}
        </header>
      )}
      {children}
      {footer && <footer className="mt-4 border-t border-separator pt-3">{footer}</footer>}
    </section>
  );
}
