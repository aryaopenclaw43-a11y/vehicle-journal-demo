
import type { ComponentType, ReactNode } from "react";

import { TriangleAlert } from "lucide-react";

import { cn } from "@/lib/cn";

import { Btn } from "./button";
import { CarDrawing } from "./car-drawing";

/**
 * "Not yet" state (H3, 25): a thin line drawing of the car in a fitting pose, one sentence saying why and when it fills in,
 * and optionally one action. An `icon` can still be given instead of the drawing. No fake zero values.
 */
export function EmptyState({
  icon: Icon,
  pose = "parked",
  action,
  children,
  className,
}: {
  icon?: ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;
  pose?: "parked" | "plugged" | "road";
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-4 py-6 text-center", className)}>
      {Icon ? <Icon className="size-7 text-text-3" strokeWidth={1.75} aria-hidden /> : <CarDrawing pose={pose} />}
      <p className="t-subhead max-w-[36ch] text-text-2">{children}</p>
      {action}
    </div>
  );
}

/** Error card for error.tsx: icon, what failed, "Try again". */
export function ErrorCard({
  title = "Something went wrong",
  children,
  onRetry,
  pulledOver = false,
}: {
  pulledOver?: boolean;
  title?: string;
  children?: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-[20px] border bg-surface-1 p-6 text-center shadow-[var(--card-highlight)]"
    >
      {pulledOver ? (
        <CarDrawing pose="shoulder" />
      ) : (
        <span className="grid size-10 place-items-center rounded-[8px] bg-warn/14 text-warn">
          <TriangleAlert className="size-[22px]" strokeWidth={1.75} aria-hidden />
        </span>
      )}
      <h2 className="t-headline">{title}</h2>
      {children && <p className="t-subhead text-text-2">{children}</p>}
      {onRetry && (
        <Btn variant="primary" onClick={onRetry}>
          Try again
        </Btn>
      )}
    </div>
  );
}

/** Skeleton shaped like a card: slow shimmer in surface-2. */
export function SkeletonCard({ className, lines = 3 }: { className?: string; lines?: number }) {
  return (
    <div aria-hidden="true" className={cn("rounded-[20px] border bg-surface-1 p-5", className)}>
      <div className="shimmer h-4 w-1/3 rounded-[8px]" />
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: lines }, (_, i) => (
          <div key={i} className="shimmer h-3.5 rounded-[8px]" style={{ width: `${92 - i * 14}%` }} />
        ))}
      </div>
    </div>
  );
}

/** Route loading skeleton shaped like the real page: a large title, then cards. */
export function PageSkeleton({ variant = "cards" }: { variant?: "home" | "cards" | "list" | "car" | "dials" }) {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-4">
      <div aria-hidden="true" className="shimmer h-10 w-48 rounded-[12px]" />
      {variant === "home" && <SkeletonCard className="h-[min(52vh,520px)] min-h-[360px] rounded-[28px]" lines={4} />}
      {variant === "car" && <div aria-hidden="true" className="shimmer h-[min(42vw,420px)] min-h-[200px] w-full rounded-[28px]" />}
      {variant === "dials" && (
        <div aria-hidden="true" className="grid grid-cols-3 gap-3 md:gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid place-items-center rounded-[20px] border bg-surface-1 p-4">
              <div className="shimmer aspect-square w-full max-w-44 rounded-full" />
            </div>
          ))}
        </div>
      )}
      {variant !== "dials" && variant !== "car" && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonCard key={i} lines={2} />
          ))}
        </div>
      )}
      {variant === "list" ? (
        <div className="grid gap-4 md:grid-cols-2">
          <SkeletonCard lines={6} />
          <SkeletonCard lines={6} />
        </div>
      ) : (
        <SkeletonCard lines={5} />
      )}
    </div>
  );
}
