"use client";

import type { ReactNode } from "react";

import Link from "next/link";

import { useFeed } from "@/components/live/feed-status";
import { useCar } from "@/components/views/use-car";
import { useDiscreet, useHideAmounts } from "@/lib/motion-pref";
import type { CarSnapshot } from "@/server/snapshot";

function B({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-bold underline decoration-accent decoration-2 underline-offset-4 hover:text-accent" data-private>
      {children}
    </Link>
  );
}

/**
 * The sentence (work order 8, item 108, first version): Home as one large paragraph in the serif. Every bold word is live and links to the page it comes from.
 * The wording changes with the car's state (charging, driving, parked). Money words become dots with Hide amounts and Privacy.
 * Not built: "tomorrow needs N%" (no tomorrow figure is in the shared snapshot) and a place name for where the car is parked.
 */
export function SentenceView({ snapshot }: { snapshot: CarSnapshot }) {
  const reachable = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const hideAmounts = useHideAmounts();
  const discreet = useDiscreet();
  const hide = hideAmounts || discreet;
  const s = snapshot;
  const temp = car.outside == null ? null : `${Math.round(car.outside)} °C`.replace("-", "−");
  const earned = s.today?.earned ?? 0;
  const state = car.charging ? "charging" : car.driving ? "driving" : "parked";
  return (
    <div className="mx-auto grid min-h-[60dvh] max-w-3xl content-center">
      <p className="t-serif text-3xl leading-snug sm:text-5xl sm:leading-snug">
        Your car is at <B href="/battery">{car.battery == null ? "an unknown level" : `${Math.round(car.battery)}%`}</B>, {state}
        {car.charging && car.kw != null ? (
          <>
            {" "}
            at <B href="/charging">{car.kw.toFixed(1)} kW</B>
          </>
        ) : null}
        {car.driving && car.speed != null ? (
          <>
            {" "}
            at <B href="/drives">{Math.round(car.speed)} km/h</B>
          </>
        ) : null}
        {car.range != null ? (
          <>
            , with <B href="/battery">{Math.round(car.range)} km</B> of range
          </>
        ) : null}
        {s.today ? (
          <>
            , and has driven <B href="/drives">{Math.round(s.today.km)} km</B> today
          </>
        ) : null}
        {earned > 0 ? (
          <>
            {" "}
            and earned <B href="/money">{hide ? "$•••" : `$${Math.round(earned)}`}</B>
          </>
        ) : null}
        .{" "}
        {temp ? (
          <>
            It&apos;s <B href="/winter">{temp}</B> outside.{" "}
          </>
        ) : null}
        {s.doc && s.doc.left != null && s.doc.left <= 30 ? (
          <>
            <B href="/glovebox">{s.doc.title}</B> runs out in {s.doc.left} {s.doc.left === 1 ? "day" : "days"}.
          </>
        ) : null}
      </p>
      {!reachable ? <p className="t-footnote mt-6 text-text-3">The words use the last saved values (the car is not reporting live).</p> : null}
    </div>
  );
}
