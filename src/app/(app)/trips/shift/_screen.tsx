"use client";

import { useActionState, useCallback, useEffect, useEffectEvent, useRef, useState, useTransition } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { CircleParking, Play, Plus, Square } from "lucide-react";

import { Btn, Card, InfoButton, NumberField, Sheet } from "@/components/kit";
import { Dial } from "@/components/kit/dial";
import { FloatingReadings } from "@/components/kit/floating-readings";
import { useLive } from "@/components/live/live-provider";
import type { LngLat, MapTiles } from "@/components/map/journal-map";
import { LazyMap } from "@/components/map/lazy-map";
import { breakVisible } from "@/lib/break-reminder";
import { num } from "@/lib/car";
import { tone } from "@/lib/feedback";
import { money } from "@/lib/format";
import { useHideAmounts, usePrivacy } from "@/lib/motion-pref";
import type { DriveReason } from "@/lib/motivation";
import { toast } from "@/lib/toast";
import type { ClosingCard, ShiftScreen as Data } from "@/server/shift";

import { NeonShiftSign } from "../../_components/neon-shift-sign";
import { WhyIDrive } from "../../_components/why-i-drive";
import { EarningsSheet } from "../../money/_components/entry-sheets";
import { endShift, type FormState, savePaidKm, startShift } from "../earnings/actions";
import { closingCard } from "./actions";

type Preview = "moving" | "asleep" | "nospeed" | null;

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
const hm = (min: number) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;

/** The shift screen is dark only: it sets the dark theme while it is open and puts the owner's choice back after. */
function useForceDark() {
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.getAttribute("data-theme");
    root.setAttribute("data-theme", "dark");
    return () => {
      if (prev == null) root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", prev);
    };
  }, []);
}

/** Keeps the screen on while a shift runs, where the browser allows it. Released when the screen closes or the shift ends. */
function useWakeLock(active: boolean) {
  const [state, setState] = useState<"on" | "off" | "unsupported">("off");
  useEffect(() => {
    if (!active) {
      setState("off");
      return;
    }
    const wl = (
      navigator as Navigator & {
        wakeLock?: {
          request: (
            t: "screen",
          ) => Promise<{ release: () => Promise<void>; addEventListener: (e: string, f: () => void) => void }>;
        };
      }
    ).wakeLock;
    if (!wl) {
      setState("unsupported");
      return;
    }
    let lock: Awaited<ReturnType<typeof wl.request>> | null = null;
    let dead = false;
    const grab = async () => {
      try {
        const l = await wl.request("screen");
        if (dead)
          return void l.release().catch(() => {
            /* An expired wake lock or unavailable trace is recoverable. */
          });
        lock = l;
        setState("on");
        l.addEventListener("release", () => !dead && setState("off"));
      } catch {
        if (!dead) setState("off");
      }
    };
    const again = () => document.visibilityState === "visible" && void grab();
    void grab();
    document.addEventListener("visibilitychange", again);
    return () => {
      dead = true;
      document.removeEventListener("visibilitychange", again);
      void lock?.release().catch(() => {
        /* An expired wake lock or unavailable trace is recoverable. */
      });
    };
  }, [active]);
  return state;
}

export function ShiftScreen({
  data,
  reason,
  tiles,
  preview,
}: {
  data: Data;
  reason: DriveReason | null;
  tiles: MapTiles;
  preview: Preview;
}) {
  useForceDark();
  const router = useRouter();
  const hide = useHideAmounts();
  const privacy = usePrivacy();
  const hidden = hide || privacy;
  const cash = (n: number) => (hidden ? "$•••" : money(n, true));
  const { snap, mode } = useLive();
  const [pending, run] = useTransition();
  const [now, setNow] = useState(data.nowMs);
  const [add, setAdd] = useState(false);
  const [paid, setPaid] = useState<{ id: number; km: number } | null>(null);
  const [card, setCard] = useState<ClosingCard | null>(null);
  const [cardOpen, setCardOpen] = useState(false);
  const shiftId = useRef<number | null>(null);

  const open = data.open;
  if (open) shiftId.current = open.id;
  const wake = useWakeLock(!!open);
  const [breakDone, setBreakDone] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [open]);

  // ---- live values, or the fixtures a ?preview= asks for ----
  const raw = (k: string) => snap?.values[k]?.value;
  const v = (k: string): string | undefined => {
    if (preview === "moving")
      return ({ state: "driving", speed: "42", battery_level: "58" } as Record<string, string>)[k] ?? raw(k);
    if (preview === "asleep") return k === "state" ? "asleep" : undefined;
    if (preview === "nospeed") return undefined;
    return raw(k);
  };
  const state = v("state");
  const speed = num(v("speed"));
  const speedKnown = state != null || speed != null;
  const moving = state === "driving" || (speed ?? 0) > 0;
  const liveBattery = num(v("battery_level"));
  const asleep = state === "asleep" || state === "offline" || state === "suspended" || liveBattery == null;
  const battery = liveBattery ?? data.saved.battery;
  const liveOdo = num(v("odometer"));
  const odo = liveOdo ?? data.saved.odometer;
  const lat = num(v("latitude")) ?? data.saved.lat;
  const lon = num(v("longitude")) ?? data.saved.lon;
  const heading = num(v("heading"));

  // The sheet must not stay open once the car starts to move.
  useEffect(() => {
    if (moving) setAdd(false);
  }, [moving]);

  // ---- the shift's light trail: saved positions, topped up by live points ----
  const [trace, setTrace] = useState<LngLat[]>([]);
  useEffect(() => {
    if (!open) return setTrace([]);
    let dead = false;
    const load = async () => {
      try {
        const j = (await (await fetch("/api/shift/trail", { cache: "no-store" })).json()) as { points: LngLat[] };
        if (!dead) setTrace(j.points);
      } catch {
        /* An expired wake lock or unavailable trace is recoverable. */
      }
    };
    void load();
    const t = window.setInterval(load, 30_000);
    return () => {
      dead = true;
      window.clearInterval(t);
    };
  }, [open]);
  const liveLat = num(raw("latitude"));
  const liveLon = num(raw("longitude"));
  useEffect(() => {
    if (!open || liveLat == null || liveLon == null) return;
    setTrace((tr) => {
      const last = tr[tr.length - 1];
      return last && last[0] === liveLon && last[1] === liveLat ? tr : [...tr, [liveLon, liveLat]];
    });
  }, [open, liveLat, liveLon]);

  // ---- estimates, only from this shift's own readings ----
  const elapsedMs = open ? Math.max(0, now - new Date(open.startedAt).getTime()) : 0;
  const hours = elapsedMs / 3_600_000;
  const startB = data.atStart?.battery ?? null;
  const used = startB != null && liveBattery != null ? startB - liveBattery : null;
  let more: number | null = null;
  if (!asleep && liveBattery != null && used != null && used >= 3 && hours >= 0.5 && !data.chargedDuring) {
    more = Math.max(0, (liveBattery - 5) / (used / hours));
  }
  const km = open && odo != null && data.atStart?.odometer != null ? Math.max(0, odo - data.atStart.odometer) : null;
  const cost = km != null && km > 0 && data.elecPerKm != null ? km * data.elecPerKm : null;

  const goalPct = data.goal && data.goal > 0 ? Math.min(1, data.weekEarned / data.goal) : 0;
  const tonight = data.tonight.entered;

  let line = "Parked. Ready when you are.";
  if (!speedKnown) line = "Live speed is unavailable.";
  else if (moving) line = "Moving. Add earnings when you park.";
  else if (open?.paidKm != null && km != null) line = `Dead km so far: ${Math.max(0, Math.round(km - open.paidKm))}`;
  else if (cost != null)
    line = `Charging at home would cost about ${cash(cost)} for tonight's driving (${Math.round(km as number)} km, an estimate).`;
  else if (km != null && km > 0) line = `${Math.round(km)} km driven this shift.`;

  // ---- ending a shift: paid km, then the closing card ----
  const openCard = useCallback(async (id: number) => {
    const c = await closingCard(id);
    setCard(c);
    setCardOpen(true);
  }, []);
  const finish = () =>
    run(async () => {
      const id = open?.id;
      if (id == null) return;
      const r = await endShift();
      if (!r.ok) return void toast.error(r.message);
      const c = await closingCard(id);
      setPaid({ id, km: c?.kmDriven ?? 0 });
    });
  const begin = () =>
    run(async () => {
      const r = await startShift();
      if (r.ok) toast.success(r.message);
      else toast.error(r.message);
    });
  // While the closing card is open, pick up earnings added or undone from the receipt.
  useEffect(() => {
    if (!cardOpen || shiftId.current == null) return;
    const id = shiftId.current;
    const t = window.setInterval(() => void closingCard(id).then((c) => c && setCard(c)), 4000);
    return () => window.clearInterval(t);
  }, [cardOpen]);
  const afterPaid = async () => {
    const id = paid?.id;
    setPaid(null);
    if (id != null) await openCard(id);
  };

  const big = "press min-h-16 w-full rounded-[18px] px-6 text-lg font-semibold";
  // Break reminder: only while parked, within ten minutes of a long stretch ending, and gone once tapped.
  const breakShow =
    !!open &&
    breakVisible({
      on: data.breakOn,
      run: data.run,
      after: data.breakAfter,
      moving,
      speedKnown,
      now,
      dismissedRun: breakDone,
    });
  useEffect(() => {
    if (breakShow) tone("alert");
  }, [breakShow]);
  const tonightTick = data.usual && data.usual > 0 ? Math.min(1, tonight / data.usual) : 0;
  const drivingStatus = !speedKnown ? "Speed unavailable" : moving ? "Moving" : "Parked";

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 text-foreground">
      <h1 className="sr-only">Shift</h1>

      {/* Top: the clock and the trail */}
      <section aria-label="Shift clock" className="flex items-end justify-between gap-3">
        <div>
          <p className="t-subhead text-text-2">
            {open ? `On shift since ${open.startedLabel}` : "Not on shift"}{" "}
            <NeonShiftSign running={!!open} className="ml-2 align-middle" />
          </p>
          <p className="figure t-serif text-[52px] leading-none tabular-nums sm:text-[64px]" aria-live="off">
            {open ? clock(elapsedMs) : "0:00:00"}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span
            role="status"
            className={`t-subhead inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 font-semibold ${moving ? "text-warn" : "text-good"}`}
          >
            <CircleParking className="size-5" aria-hidden />
            {drivingStatus}
          </span>
          <FloatingReadings
            title="Shift"
            financial
            note={open ? "Shift in progress" : "Not on shift"}
            rows={[
              { label: "Elapsed", value: clock(elapsedMs) },
              { label: "Vehicle status", value: drivingStatus },
              { label: "Battery", value: battery == null ? "Unavailable" : `${Math.round(battery)}%` },
              { label: "Entered for today", value: cash(tonight) },
            ]}
          />
        </div>
      </section>

      {!speedKnown && (
        <p className="t-subhead text-text-2">
          Live speed is unavailable, so the screen cannot tell whether the car is moving. Add earnings only when parked.
        </p>
      )}

      {open && (
        <section
          aria-label="Shift trail"
          className="relative h-52 overflow-hidden rounded-[24px] border bg-surface-1 sm:h-64"
        >
          {privacy ? (
            <div className="grid h-full place-items-center p-4 text-center">
              <p className="t-subhead text-text-2">The map is hidden in privacy mode.</p>
            </div>
          ) : lat != null && lon != null ? (
            <LazyMap
              car={{ lat, lon, heading, driving: moving }}
              path={trace}
              follow
              tiles={tiles}
              theme="dark"
              trailsDefault
              liveMarker={!!snap?.connected && !asleep}
              label="This shift's light trail"
              className="h-full rounded-none"
            />
          ) : (
            <div className="grid h-full place-items-center p-4 text-center">
              <p className="t-subhead text-text-2">No position saved yet.</p>
            </div>
          )}
        </section>
      )}

      {open ? (
        <>
          {/* Middle: three dials */}
          <section aria-label="Shift dials" className="grid gap-3 md:grid-cols-3">
            <DialCard
              title="Battery"
              info={
                <InfoButton
                  title="Battery and pace"
                  math={[
                    { label: "Battery at the start of the shift", value: startB == null ? "not saved" : `${startB}%` },
                    { label: "Battery now", value: battery == null ? "unknown" : `${battery}%` },
                    { label: "Used in this shift", value: used == null ? "–" : `${used} points` },
                    { label: "Hours so far", value: hours.toFixed(1) },
                  ]}
                >
                  <p>
                    The pace estimate uses only this shift: the percent used so far divided by the hours so far, kept to
                    a 5% reserve. It needs 30 minutes and 3 points used, a live reading, and no charging during the
                    shift. When the car sleeps the saved value is shown and no estimate is made.
                  </p>
                </InfoButton>
              }
            >
              <Dial
                value={(battery ?? 0) / 100}
                tone={battery != null && battery < 20 ? "warn" : "good"}
                size={132}
                label={battery == null ? "Battery unknown" : `Battery ${battery} percent`}
                center={<span className="t-title-2 figure">{battery == null ? "–" : `${battery}%`}</span>}
              />
              <p className="t-subhead text-center text-text-2">
                {asleep
                  ? `Saved value${data.saved.atLabel ? ` from ${data.saved.atLabel}` : ""}; no pace estimate while the car sleeps.`
                  : more != null
                    ? `Enough for about ${hm(Math.round(more * 60))} more at tonight's pace (estimate).`
                    : "A pace estimate needs 30 minutes and a few points used."}
              </p>
            </DialCard>

            <DialCard
              title="Tonight"
              info={
                <InfoButton
                  title="Earnings tonight"
                  math={[
                    { label: `Entered for ${data.day}`, value: cash(tonight) },
                    { label: "Entries", value: String(data.tonight.count) },
                  ]}
                >
                  <p>
                    This adds the earnings entries typed for exactly today. An entry that covers several days is not
                    assigned to a shift
                    {data.tonight.ranged
                      ? `, and ${data.tonight.ranged} such ${data.tonight.ranged === 1 ? "entry covers" : "entries cover"} today`
                      : ""}
                    . The hand compares tonight with your usual evening
                    {data.usual
                      ? ` (${cash(data.usual)})`
                      : ", which appears after four recent shift days have daily earnings"}
                    .
                  </p>
                </InfoButton>
              }
            >
              <Dial
                value={tonightTick}
                hidden={hidden}
                size={132}
                label={`Entered for today ${hidden ? "hidden" : money(tonight, true)}`}
                center={<span className="t-title-2 figure">{cash(tonight)}</span>}
              />
              <p className="t-subhead text-center text-text-2">
                Entered for today{data.tonight.ranged ? ". A range entry covering today is not counted." : "."}
              </p>
            </DialCard>

            <DialCard
              title="Weekly goal"
              info={
                <InfoButton title="Weekly goal" changeHref="/settings/trips" changeLabel="Trip settings">
                  <p>All earnings with tips from Monday to today, against your weekly goal.</p>
                </InfoButton>
              }
            >
              <Dial
                value={goalPct}
                hidden={hidden || !data.goal}
                tone={goalPct >= 1 ? "good" : "accent"}
                size={132}
                label={data.goal ? `${Math.round(goalPct * 100)} percent of the weekly goal` : "No weekly goal set"}
                center={
                  <span className="t-title-2 figure">
                    {data.goal ? (hidden ? "•••" : `${Math.round(goalPct * 100)}%`) : "–"}
                  </span>
                }
              />
              <p className="t-subhead text-center text-text-2">
                {data.goal ? `${cash(data.weekEarned)} of ${cash(data.goal)} this week` : "No weekly goal set."}
              </p>
              {!data.goal && (
                <Btn asChild variant="plain" className="min-h-16">
                  <Link href="/settings/trips">Set a weekly goal</Link>
                </Btn>
              )}
            </DialCard>
          </section>

          {/* Bottom line */}
          <p className="t-title-3 text-center" role="status">
            {line}
          </p>
          {breakShow && data.run && (
            <button
              type="button"
              onClick={() => setBreakDone(data.run?.endedAt ?? null)}
              className="press min-h-16 rounded-[18px] border px-6 text-center t-headline text-champagne"
            >
              {hm(Math.round(data.run.minutes))} at the wheel. A short stop helps.{" "}
              <span className="t-subhead text-text-2">Tap to dismiss.</span>
            </button>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {moving ? (
              <p
                role="status"
                className="t-headline flex min-h-16 items-center justify-center gap-2 rounded-[18px] border px-6 text-text-2"
              >
                <CircleParking className="size-6" aria-hidden /> Park to add earnings
              </p>
            ) : (
              <Btn variant="primary" className={big} onClick={() => setAdd(true)}>
                <Plus className="!size-6" aria-hidden /> Add earnings
              </Btn>
            )}
            <Btn className={big} disabled={pending} onClick={finish}>
              <Square className="!size-5" aria-hidden /> End shift
            </Btn>
          </div>
          <p className="t-subhead text-center text-text-2">
            {wake === "on"
              ? "Screen stays on during the shift."
              : wake === "unsupported"
                ? "This browser cannot keep the screen on; it may sleep."
                : "The browser did not allow keeping the screen on; it may sleep."}
          </p>
        </>
      ) : (
        <Card className="grid gap-3 p-4">
          <p className="t-headline">{card ? "Shift ended." : "Press Start shift when you go online."}</p>
          <p className="t-subhead text-text-2">
            Drives inside a shift are tagged Uber automatically, unless you tagged them yourself. The shift ends by
            itself once the car has been parked at home for 30 minutes.
          </p>
          <Btn variant="primary" className={big} disabled={pending} onClick={begin}>
            <Play className="!size-5" aria-hidden /> Start shift
          </Btn>
          <Btn asChild variant="plain" className="min-h-16">
            <Link href="/trips/earnings">Earnings and shift history</Link>
          </Btn>
        </Card>
      )}

      <WhyIDrive reason={reason} />

      <EarningsSheet
        open={add}
        onOpenChange={(o) => {
          setAdd(o);
          if (!o) {
            router.refresh();
            if (cardOpen && shiftId.current != null) void openCard(shiftId.current);
          }
        }}
        today={data.day}
        forDay={card?.day ?? data.day}
      />

      <PaidKmSheet paid={paid} onDone={afterPaid} />

      <Sheet open={cardOpen} onOpenChange={setCardOpen} title="Shift finished">
        {card ? (
          <ClosingBody
            card={card}
            cash={cash}
            hidden={hidden}
            onAdd={() => setAdd(true)}
            onDone={() => {
              setCardOpen(false);
              router.refresh();
            }}
          />
        ) : (
          <p className="t-subhead text-text-2">
            The shift ended. Its figures could not be loaded; they are on the Earnings page.
          </p>
        )}
      </Sheet>
    </div>
  );
}

function DialCard({ title, info, children }: { title: string; info: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card title={title} info={info} className="grid justify-items-center gap-3">
      {children}
    </Card>
  );
}

/** The paid-km step, the same save as the Earnings page. Skipping leaves it empty. */
function PaidKmSheet({ paid, onDone }: { paid: { id: number; km: number } | null; onDone: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(savePaidKm, null);
  const finish = useEffectEvent(onDone);
  useEffect(() => {
    if (state?.ok) finish();
  }, [state]);
  return (
    <Sheet open={!!paid} onOpenChange={(o) => !o && onDone()} title="Paid km">
      {paid && (
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={paid.id} />
          <p className="t-subhead text-text-2">
            {paid.km.toFixed(1)} km driven in this shift. How many were paid, with a passenger? The rest are counted as
            dead km.
          </p>
          <NumberField label="Paid km" unit="km" name="paid_km" />
          {state && !state.ok && (
            <p role="alert" className="t-subhead text-bad">
              {state.message}
            </p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <Btn className="min-h-16" onClick={onDone}>
              Skip
            </Btn>
            <Btn type="submit" variant="primary" className="min-h-16" disabled={pending}>
              Save
            </Btn>
          </div>
        </form>
      )}
    </Sheet>
  );
}

function ClosingBody({
  card,
  cash,
  hidden,
  onAdd,
  onDone,
}: {
  card: ClosingCard;
  cash: (n: number) => string;
  hidden: boolean;
  onAdd: () => void;
  onDone: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      {card.entered > 0 ? (
        <p className="t-serif text-[26px] leading-snug">
          Tonight: {cash(card.entered)} in {hm(card.minutes)}.
        </p>
      ) : (
        <>
          <p className="t-serif text-[26px] leading-snug">{hm(card.minutes)} on shift.</p>
          <p className="t-subhead text-text-2">
            No earnings are entered for {card.dayLabel}, so nothing can be shown for tonight.
          </p>
          <Btn variant="primary" className="min-h-16" onClick={onAdd}>
            <Plus aria-hidden /> Add earnings
          </Btn>
        </>
      )}
      <ul className="t-subhead flex flex-col gap-2 text-text-2">
        {card.coveredAfterMin != null && !hidden && (
          <li>
            Tonight you covered the day&apos;s car costs after about{" "}
            {Math.floor(card.coveredAfterMin / 60) > 0 ? `${Math.floor(card.coveredAfterMin / 60)} h ` : ""}
            {card.coveredAfterMin % 60} m. An estimate: the day&apos;s entered earnings spread evenly over the shift.
          </li>
        )}
        {card.daysCloser != null && card.daysCloser > 0 && !hidden && (
          <li>
            An evening like this each week moves the finish line about {card.daysCloser.toFixed(1)} days closer. This is
            a what-if estimate from the Playground&apos;s method.
          </li>
        )}
        <li>
          This week:{" "}
          {card.goal && card.goal > 0
            ? `${cash(card.weekEarned)} of ${cash(card.goal)}`
            : `${cash(card.weekEarned)}, no weekly goal set`}
          .
        </li>
        {card.kmDriven > 0 && (
          <li>
            {card.kmDriven.toFixed(1)} km driven{card.deadKm != null ? `, ${card.deadKm.toFixed(1)} dead` : ""}.
          </li>
        )}
        <li>
          Based on earnings typed for {card.dayLabel}
          {card.entries === 0 ? "" : ` (${card.entries} ${card.entries === 1 ? "entry" : "entries"})`}. Entries that
          cover several days are not assigned to a shift{card.ranged ? `; ${card.ranged} covers this day` : ""}.
        </li>
      </ul>
      <Btn className="min-h-16" onClick={onDone}>
        Done
      </Btn>
    </div>
  );
}
