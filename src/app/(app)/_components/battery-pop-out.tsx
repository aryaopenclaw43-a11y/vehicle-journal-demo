import { FloatingReadings } from "@/components/kit/floating-readings";

export function BatteryPopOut({ battery, range, note, className }: { battery: number | null; range: number | null; note?: string; className?: string }) {
  return <FloatingReadings title="Battery" note={note} className={className} rows={[
    { label: "Battery", value: battery == null ? "Unavailable" : `${Math.round(battery)}%` },
    { label: "Rated range", value: range == null ? "Unavailable" : `${Math.round(range)} km` },
  ]} />;
}
