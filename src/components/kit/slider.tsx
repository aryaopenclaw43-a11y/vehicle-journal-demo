"use client";

import { Slider as SliderPrimitive } from "radix-ui";

import { cn } from "@/lib/cn";
import { feedback } from "@/lib/feedback";

/**
 * Slider: track 6 px, filled part champagne, thumb 28 px white with shadow, 44 px hit area.
 * Preset chips sit under it as 44 px targets.
 */
export function KSlider({
  value,
  onChange,
  min,
  max,
  step = 1,
  disabled = false,
  haptics = true,
  label,
  presets,
  marker,
  valueText,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  haptics?: boolean;
  label: string;
  presets?: { label: string; value: number }[];
  marker?: number;
  valueText?: string;
  className?: string;
}) {
  const steps = Math.round((max - min) / step);
  const ticks = steps <= 40 ? steps + 1 : marker != null ? 11 : 0;
  return (
    <div className={cn("w-full", className)}>
      <SliderPrimitive.Root
        value={[value]}
        onValueChange={([v]) => {
          if (haptics && v !== value) feedback();
          onChange(v);
        }}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        className="relative flex h-11 w-full touch-none items-center select-none"
      >
        {/* H3 (23): fine ticks at each step when there are not too many. */}
        {ticks > 0 && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-[14px] top-1/2 flex -translate-y-[calc(50%+9px)] justify-between">
            {Array.from({ length: ticks }, (_, i) => (
              <span key={i} className="h-1.5 w-px bg-text-3/50" />
            ))}
          </span>
        )}
        <SliderPrimitive.Track className="relative h-1.5 grow rounded-full bg-surface-3">
          <SliderPrimitive.Range className="absolute h-full rounded-full bg-champagne" />
          {marker != null && max > min && <span aria-hidden="true" className="pointer-events-none absolute top-1/2 z-10 h-3.5 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
            style={{ left: `${Math.min(100, Math.max(0, ((marker - min) / (max - min)) * 100))}%` }} />}
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          aria-label={label}
          aria-valuetext={valueText}
          className="block size-7 rounded-full bg-white shadow-[0_2px_8px_rgb(0_0_0/0.4)] outline-none transition-transform duration-[var(--dur-fast)] active:scale-110 focus-visible:ring-2 focus-visible:ring-champagne focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]"
        />
      </SliderPrimitive.Root>
      {presets && (
        <div className="mt-1 flex flex-wrap gap-2">
          {presets.map((p) => {
            const on = p.value === value;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => onChange(p.value)}
                aria-pressed={on}
                className={cn(
                  "press min-h-11 rounded-full px-4 t-subhead font-medium",
                  on ? "bg-champagne text-on-accent" : "bg-surface-2 text-foreground hover:bg-surface-3",
                )}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
