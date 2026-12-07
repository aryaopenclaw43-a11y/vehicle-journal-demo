import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * Large title (34/41, bold) with an optional "i" beside it, an optional line under it, and page actions on the right.
 * Page intro paragraphs are gone; their words live in the "i" (design report 6.3).
 */
export function PageHeader({ title, info, sub, actions, className }: { title: ReactNode; info?: ReactNode; sub?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-3", className)}>
      <div className="min-w-0">
        <div className="flex items-center gap-1">
          <h1 className="t-large-title">{title}</h1>
          {info && <div className="-mb-1">{info}</div>}
        </div>
        {sub && <p className="t-subhead text-text-2">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}
