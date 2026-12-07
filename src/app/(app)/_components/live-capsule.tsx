"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { BatteryCharging, CarFront, CircleCheck, DoorOpen, Timer } from "lucide-react";

import { useLive } from "@/components/live/live-provider";
import { cn } from "@/lib/cn";
import { num } from "@/lib/car";
import { tone } from "@/lib/feedback";

const hm = (h: number) => (h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, "0")} min`);
const DONE_FOR_MS = 15 * 60_000;

/**
 * G1 (4): a small pill in the top bar that appears only while something is happening, on every page. It changes between
 * charging (power and time left), driving (km so far and the gas saved so far, an estimate from the usual per-km saving),
 * charge complete, and a door left open. A tap opens the right page.
 */
export function LiveCapsule({ savingPerKm, shiftSince = null }: { savingPerKm: number | null; shiftSince?: string | null }) {
  const path = usePathname();
  const [shiftNow, setShiftNow] = useState<number | null>(null);
  useEffect(() => {
    if (!shiftSince) return;
    setShiftNow(Date.now());
    const t = window.setInterval(() => setShiftNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, [shiftSince]);
  const { snap } = useLive();
  const v = (k: string) => snap?.values[k]?.value;
  const state = v("state");
  const charging = state === "charging";
  const driving = state === "driving";
  const odo = num(v("odometer"));
  const start = useRef<number | null>(null);
  const was = useRef<string | undefined>(undefined);
  const [doneAt, setDoneAt] = useState<number | null>(null);

  useEffect(() => {
    if (driving && start.current == null && odo != null) start.current = odo;
    if (!driving) start.current = null;
    if (was.current === "charging" && !charging && state != null) (setDoneAt(Date.now()), tone("done"));
    was.current = state;
  }, [state, driving, charging, odo]);

  // The "complete" pill goes away by itself.
  useEffect(() => {
    if (doneAt == null) return;
    const t = window.setTimeout(() => setDoneAt(null), DONE_FOR_MS);
    return () => window.clearTimeout(t);
  }, [doneAt]);

  const doorOpen = v("doors_open") === "true" && !driving;
  const doorWas = useRef(false);
  useEffect(() => {
    if (doorOpen && !doorWas.current) tone("alert");
    doorWas.current = doorOpen;
  }, [doorOpen]);
  let kind: "door" | "charge" | "drive" | "done" | "shift" | null = null;
  const onShift = shiftSince != null && path !== "/trips/shift";
  if (doorOpen) kind = "door";
  else if (charging) kind = "charge";
  else if (onShift) kind = "shift";
  else if (driving) kind = "drive";
  else if (doneAt != null) kind = "done";
  if (!kind) return null;

  const kw = num(v("charger_power"));
  const toFull = num(v("time_to_full_charge"));
  const trip = start.current != null && odo != null ? Math.max(0, odo - start.current) : null;
  const saved = trip != null && savingPerKm != null ? trip * savingPerKm : null;

  const view = {
    door: { href: "/car", Icon: DoorOpen, text: "Door open", tone: "text-warn", spoken: "A door is open. Opens the Car page." },
    charge: {
      href: "/charging",
      Icon: BatteryCharging,
      text: `${kw != null ? `${kw} kW` : "Charging"}${toFull != null && toFull > 0 ? ` · ${hm(toFull)}` : ""}`,
      tone: "text-good",
      spoken: `Charging${kw != null ? ` at ${kw} kilowatts` : ""}${toFull != null && toFull > 0 ? `, ${hm(toFull)} left` : ""}. Opens Charging.`,
    },
    drive: {
      href: "/?view=map",
      Icon: CarFront,
      text: trip != null ? `${trip < 10 ? trip.toFixed(1) : Math.round(trip)} km${saved != null ? ` · ~$${saved.toFixed(2)} saved` : ""}` : "Driving",
      tone: "text-accent",
      spoken: `Driving${trip != null ? `, ${trip.toFixed(1)} kilometres so far${saved != null ? `, about ${saved.toFixed(2)} dollars of gas saved, an estimate` : ""}` : ""}. Opens the map.`,
    },
    shift: {
      href: "/trips/shift",
      Icon: Timer,
      text: shiftNow == null ? "On shift" : `On shift · ${hm(Math.max(0, shiftNow - new Date(shiftSince ?? shiftNow).getTime()) / 3_600_000)}`,
      tone: "text-champagne",
      spoken: shiftNow == null ? "On shift. Opens the shift screen." : `On shift for ${hm(Math.max(0, shiftNow - new Date(shiftSince ?? shiftNow).getTime()) / 3_600_000)}. Opens the shift screen.`,
    },
    done: { href: "/charging", Icon: CircleCheck, text: "Charge complete", tone: "text-good", spoken: "The charge is complete. Opens Charging." },
  }[kind];

  return (
    <Link
      href={view.href}
      aria-label={view.spoken}
      title={kind === "drive" ? "The saving is an estimate" : undefined}
      className={cn("capsule press t-footnote flex min-h-11 max-w-[11rem] items-center gap-1.5 rounded-full border bg-surface-1/70 px-2.5 font-semibold sm:max-w-none sm:px-3", view.tone)}
    >
      <view.Icon className="size-4 shrink-0" strokeWidth={1.9} aria-hidden />
      <span className="truncate">{view.text}</span>
    </Link>
  );
}
