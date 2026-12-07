import { cn } from "@/lib/cn";

/**
 * H3 (25, 26): a thin line drawing of the car, the same outline as the X-Ray page, in a fitting pose. A plain server-safe SVG
 * (no client code) so kit/states.tsx can stay a non-client file.
 */
export function CarDrawing({ pose = "parked", className }: { pose?: "parked" | "plugged" | "road" | "shoulder"; className?: string }) {
  return (
    <svg viewBox="0 0 400 150" aria-hidden="true" className={cn("h-auto w-44 text-text-3", className)} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      {/* The road or ground under the car. */}
      {pose === "road" ? <path d="M10 126 H390" strokeDasharray="14 12" strokeOpacity="0.6" /> : <path d="M10 126 H390" strokeOpacity="0.55" />}
      {pose === "shoulder" && <path d="M10 140 H390" strokeOpacity="0.3" strokeDasharray="3 8" />}
      <g transform={pose === "shoulder" ? "translate(14 0) rotate(-2 200 126)" : undefined}>
        <path d="M70 118 H34 V94 Q34 86 44 84 L96 74 Q118 42 168 34 Q232 28 274 40 Q318 52 340 78 L368 86 Q380 90 380 100 V118 H342 M130 118 H282" />
        <path d="M112 76 Q130 52 172 46 L214 44 V76 Z M222 44 L270 46 Q312 58 328 76 H222 Z" strokeOpacity="0.7" />
        <circle cx="100" cy="118" r="26" />
        <circle cx="100" cy="118" r="11" strokeOpacity="0.5" />
        <circle cx="312" cy="118" r="26" />
        <circle cx="312" cy="118" r="11" strokeOpacity="0.5" />
      </g>
      {pose === "plugged" && <path d="M380 92 Q398 92 398 112 Q398 128 388 134" stroke="var(--good)" />}
      {pose === "shoulder" && (
        <g stroke="var(--warn)">
          <path d="M360 56 l8 -14 l8 14 z" strokeWidth="2" />
        </g>
      )}
    </svg>
  );
}
