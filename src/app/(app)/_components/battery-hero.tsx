"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { Car3D } from "@/components/car-3d";
import { InfoButton, RingGauge } from "@/components/kit";
import { Check } from "@/components/check";
import { boardPositionIds } from "@/lib/figure-ids";
import { Card } from "@/components/kit/card";
import { levelTone } from "@/components/kit/gauges";
import { useLive } from "@/components/live/live-provider";
import { RollNumber } from "@/components/motion/roll-number";
import { LiquidGauge } from "@/components/kit/liquid-gauge";
import { TiltCard } from "@/components/motion/tilt-card";
import { StudioCar } from "@/components/views/studio-car";
import { SecurityCamOverlay, useSecurityCam } from "@/components/views/security-cam";
import { useLiquid } from "@/lib/motion-pref";
import { ago, num, plugStatus } from "@/lib/car";
import { km } from "@/lib/format";

import { type PanelKey, PanelLines, PanelSide, PanelStrip, PhoneCallout, PinnedPanel, usePanelParallax } from "./pinned-panel";
import { ShowroomStage } from "./showroom-stage";
import { ChargingTheatre, type TheatreInfo } from "./charging-theatre";
import { TiltLook } from "./tilt-look";
import { readTwin, TwinMarkers } from "./twin-markers";
import { BAR_TO_PSI, type Tire, TireSheet } from "./tire-sheet";
import { BatteryPopOut } from "./battery-pop-out";

type Fallback = { battery: number | null; range: number | null; at: string | null; odometer: number | null };

/**
 * Home hero: ring gauge, one headline sentence, range and outside temperature on one line,
 * and the car drawing with its name and odometer. Plug, last update and sensor details live in the "i".
 */
export function BatteryHero({ fallback, lastSeen, carName, efficiency, lastCharge, preview, twinPreview = false, hero = "showroom", moneyLine = null, todayKm = null, theatre = null, tireAlert = { on: true, lowBar: 2.6 } }: { theatre?: TheatreInfo | null; twinPreview?: boolean; hero?: "showroom" | "compact"; moneyLine?: { text: string; good: boolean } | null; todayKm?: number | null; tireAlert?: { on: boolean; lowBar: number }; fallback: Fallback; lastSeen: string | null; carName: string; efficiency?: number | null; lastCharge?: string | null; preview?: boolean }) {
  const { snap } = useLive();
  // ?preview=charging shows the charging scene with made-up numbers, so it can be looked at without a charge running.
  const fake: Record<string, string> = preview ? { state: "charging", charger_power: "11", time_to_full_charge: "2.2", plugged_in: "true", charger_voltage: "240", charge_limit_soc: "80", tpms_pressure_fl: "2.9", tpms_pressure_fr: "2.9", tpms_pressure_rl: "2.5", tpms_pressure_rr: "2.9" } : {};
  const twinFake: Record<string, string> = twinPreview ? { doors_open: "true", sentry_mode: "true", update_available: "true", is_preconditioning: "true" } : {};
  const v = (k: string) => fake[k] ?? twinFake[k] ?? snap?.values[k]?.value;

  // Re-render every 30 s so "2 min ago" stays true.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const liveBattery = num(v("battery_level"));
  const battery = liveBattery ?? fallback.battery;
  const range = num(v("rated_battery_range_km")) ?? fallback.range;
  const odometer = num(v("odometer")) ?? fallback.odometer;
  const fromLive = liveBattery != null;
  const pct = Math.max(0, Math.min(100, battery ?? 0));

  const state = v("state");
  const plug = plugStatus(v("plugged_in"), v("charger_voltage"), v("charger_power"));
  const charging = state === "charging";
  const kw = num(v("charger_power"));
  const limit = num(v("charge_limit_soc"));
  const outside = num(v("outside_temp"));

  const headline = charging
    ? `Charging${kw ? ` at ${kw} kW` : ""}${limit ? `, up to ${limit}%` : ""}`
    : state === "driving"
      ? "On the road"
      : plug === "not plugged in"
        ? "Parked and unplugged"
        : `Parked and plugged in${plug === "plugged in" ? "" : ` on ${plug}`}`;

  // L8: while charging, the car gets more room and the charge numbers sit beside it.
  const toFull = num(v("time_to_full_charge"));
  const eff = efficiency && efficiency > 0 ? efficiency : 0.133;
  const kmPerHour = kw != null && kw > 0 ? kw / eff : null;
  const hm = (h: number) => (h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, "0")} min`);

  const liquid = useLiquid();
  const stageRef = useRef<HTMLDivElement>(null);
  usePanelParallax(stageRef);
  const [tiresOpen, setTiresOpen] = useState(false);
  const [studio, setStudio] = useState(false);
  const [phoneActive, setPhoneActive] = useState<PanelKey | null>(null);

  const asleep = state === "asleep" || state === "offline" || state === "suspended";
  const securityCam = useSecurityCam() && state === "asleep";

  const info = (

        <InfoButton
          title="Battery and range"
          figureIds={boardPositionIds}
          graphic={
            <div className="flex items-center gap-3">
              <RingGauge percent={pct} limit={limit} size={56} stroke={6} charging={charging} label={`Battery ${Math.round(pct)} percent`} />
              <p className="t-footnote text-text-2">{limit ? `The line marks the ${limit}% charge limit.` : "Charge limit not reported."}</p>
            </div>
          }
          math={[
            { label: "Plug", value: plug === "not plugged in" ? "Not plugged in" : plug === "plugged in" ? "Plugged in" : plug },
            { label: "Outside temperature", value: outside == null ? "–" : `${Math.round(outside)} °C`, note: "from the car's sensor" },
            { label: "Last update", value: lastSeen ? now == null ? "Recorded" : ago(lastSeen, now) : "No data yet", note: fromLive ? "live feed on" : "live feed off, showing saved data" },
          ]}
        >
          <p>Rated range is the distance the car shows for this charge. It is a guide, not a promise.</p>
        </InfoButton>
      
  );
  const checks = <>
    <Check name="battery.level" value={battery} />
    <Check name="battery.range" value={range} />
    <Check name="car.odometer" value={odometer} />
  </>;

  const ring = (
    <RingGauge percent={pct} limit={limit} charging={charging} size={116} stroke={9} className="size-[96px] shrink-0 md:size-[116px]" label={`Battery ${Math.round(pct)} percent`}>
      <p className="t-title-1 figure">
        {battery == null ? "–" : Math.round(battery)}
        <span className="unit">%</span>
      </p>
    </RingGauge>
  );
  const readout = (
    <div className="min-w-0">
      <p className="t-title-2">{headline}</p>
      <p className="t-subhead mt-1 text-text-2">
        {range == null ? "–" : `${Math.round(range)} km of range`}
        {outside != null && `, ${Math.round(outside)} °C outside`.replace("-", "−")}
      </p>
    </div>
  );
  const car = (className: string) => (
    <Car3D
      className={className}
      percent={pct}
      limit={limit}
      plugged={plug !== "not plugged in"}
      charging={charging}
      label={`${carName}, battery ${Math.round(pct)} percent, ${charging ? "charging" : plug === "not plugged in" ? "not plugged in" : "plugged in"}`}
    />
  );
  const chargeStats = (
    <dl className="grid grid-cols-3 gap-3 sm:grid-cols-1 sm:gap-4" aria-label="Charging now">
      <div>
        <dt className="t-footnote text-text-2">Time to full</dt>
        <dd className="t-title-2 figure">{toFull != null && toFull > 0 ? hm(toFull) : "–"}</dd>
      </div>
      <div>
        <dt className="t-footnote text-text-2">Power</dt>
        <dd className="t-title-2 figure">{kw != null ? `${kw} kW` : "–"}</dd>
      </div>
      <div>
        <dt className="t-footnote text-text-2">Range gained</dt>
        <dd className="t-title-2 figure">{kmPerHour != null ? `about ${Math.round(kmPerHour)} km/h` : "–"}</dd>
      </div>
    </dl>
  );
  const footer = (
    <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <p className="t-headline">
        {carName}
        {odometer != null && <span className="t-footnote ml-2 font-normal text-text-2">{km(odometer)} km</span>}
      </p>
      {!charging && lastCharge && <p className="t-footnote text-text-2">{lastCharge}</p>}
    </div>
  );

  if (hero === "showroom") {
    const stageState = asleep ? "asleep" : charging ? "charging" : state === "driving" ? "driving" : "idle";
    const inside = num(v("inside_temp"));
    const deg = (n: number | null) => (n == null ? "–" : `${Math.round(n)}°`.replace("-", "−"));
    const tires: Tire[] = (
      [
        ["fl", "Front left"],
        ["fr", "Front right"],
        ["rl", "Rear left"],
        ["rr", "Rear right"],
      ] as const
    )
      .map(([key, name]) => ({ key, name, bar: num(v(`tpms_pressure_${key}`)) ?? NaN, warn: v(`tpms_soft_warning_${key}`) === "true" }))
      .filter((t) => Number.isFinite(t.bar) && t.bar > 0);
    const isLow = (t: Tire) => tireAlert.on && (t.bar < tireAlert.lowBar || t.warn);
    const tireLow = tires.some(isLow);
    const plugged = plug !== "not plugged in";
    const chargeValue = charging ? (kw != null ? `${kw} kW` : "Charging") : plugged ? "Plugged in" : "Unplugged";
    const chargeNote = charging ? (toFull != null && toFull > 0 ? `${hm(toFull)} to full` : null) : !plugged ? (lastCharge ?? null) : null;

    const panels: Partial<Record<PanelKey, ReactNode>> = {
      battery: (
        <PinnedPanel title="Battery" href="/battery" info={{ title: "Battery", text: <p>The charge now and the rated range. Opens Battery health.</p> }}>
          <div className="flex items-center gap-3">
            {liquid ? (
              <LiquidGauge percent={pct} limit={limit} charging={charging} size={56} label={`Battery ${Math.round(pct)} percent`} />
            ) : (
              <RingGauge percent={pct} limit={limit} charging={charging} size={52} stroke={6} className="size-[52px] shrink-0" label={`Battery ${Math.round(pct)} percent`} />
            )}
            <div className="min-w-0">
              <p className="t-title-2 figure">
                {battery == null ? "–" : <RollNumber text={String(Math.round(battery))} />}
                <span className="unit">%</span>
              </p>
              <p className="t-footnote text-text-2">{range == null ? "–" : <><RollNumber text={String(Math.round(range))} /> km</>}</p>
            </div>
          </div>
        </PinnedPanel>
      ),
      cabin: (
        <PinnedPanel title="Cabin · Outside" href="/winter" info={{ title: "Cabin and outside", text: <p>The temperature inside the car and outside it, from the car's sensors. Opens Winter.</p> }}>
          <p className="t-title-2 figure">
            {deg(inside)} <span className="t-footnote font-normal text-text-2">inside</span>
          </p>
          <p className="t-footnote text-text-2">{deg(outside)} outside</p>
        </PinnedPanel>
      ),
      odometer: (
        <PinnedPanel title="Odometer" href="/drives" info={{ title: "Odometer and today", text: <p>Total distance on the car and the distance driven today. Opens Drives.</p> }}>
          <p className="t-title-2 figure">
            {odometer == null ? "–" : <RollNumber text={km(odometer)} />} <span className="unit">km</span>
          </p>
          <p className="t-footnote text-text-2">{todayKm == null ? "–" : `${km(todayKm)} km today`}</p>
        </PinnedPanel>
      ),
      charging: (
        <PinnedPanel title="Charging" href="/charging" info={{ title: "Charging", text: <p>The charging power and time left while charging, or whether the car is plugged in. Opens Charging.</p> }}>
          <p className="t-title-2 figure">{charging && kw != null ? <><RollNumber text={String(kw)} /> kW</> : chargeValue}</p>
          {chargeNote && <p className="t-footnote line-clamp-2 text-text-2">{chargeNote}</p>}
        </PinnedPanel>
      ),
      ...(tires.length > 0
        ? {
            tires: (
              <PinnedPanel
                title="Tires"
                onOpen={() => setTiresOpen(true)}
                tone={tireLow ? "warn" : undefined}
                info={{ title: "Tire pressures", text: <p>Pressure in psi for each tire. The panel turns amber when the tire alert is showing. Opens the details.</p> }}
              >
                <dl className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                  {tires.map((t) => (
                    <div key={t.key} className="flex items-baseline gap-1">
                      <dt className="t-caption text-text-3 uppercase">{t.key}</dt>
                      <dd className={`figure t-subhead ${isLow(t) ? "text-warn" : ""}`}>{Math.round(t.bar * BAR_TO_PSI)}</dd>
                    </div>
                  ))}
                </dl>
              </PinnedPanel>
            ),
          }
        : {}),
      ...(moneyLine
        ? {
            money: (
              <PinnedPanel title="Money" href="/money" info={{ title: "Money", text: <p>The same verdict as the Money page: how much of each loan payment the car covers. Opens Money.</p> }}>
                <p className={`t-subhead font-semibold ${moneyLine.good ? "text-good" : "text-warn"}`}>{moneyLine.text}</p>
              </PinnedPanel>
            ),
          }
        : {}),
    };
    const keys: PanelKey[] = ["battery", "charging", "tires", "cabin", "odometer", "money"];
    const shown = keys.filter((k) => panels[k]);

    return (
      <TiltCard className="h-full">
        <Card variant="hero" className="h-full overflow-hidden p-0 md:p-0 [&>header]:absolute [&>header]:top-5 [&>header]:right-5 [&>header]:z-10 [&>header]:mb-0" info={info}>
          {checks}
          <h2 className="sr-only">Your car right now</h2>
          <div ref={stageRef} className="h-full">
            <ShowroomStage state={stageState} kw={kw} tempC={outside}>
              <TwinMarkers twin={readTwin(v)} />
              <TiltLook target={stageRef} />
              {theatre && <ChargingTheatre info={theatre} preview={!!preview} charging={charging} />}
              <PanelSide side="L" panels={panels} />
              <div className="p-5 pr-14 lg:px-[26%] lg:pt-6 lg:text-center">
                <p className="t-title-2">{headline}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 lg:justify-center">
                  <button type="button" aria-pressed={studio} onClick={() => setStudio(!studio)} className="press min-h-11 rounded-full border px-3 text-sm aria-pressed:border-champagne">Studio view</button>
                  <BatteryPopOut battery={battery} range={range} />
                </div>
              </div>
              {/* Wheels sit on the floor line, about 72% of the stage height. */}
              <div className="hero-car relative min-h-0 flex-1 overflow-hidden px-2 pb-[6%]" data-security-cam-frame={securityCam || undefined} style={{ opacity: asleep && !securityCam ? 0.6 : 1, transition: "opacity 600ms var(--ease-out)" }}>
                {studio ? <StudioCar /> : car("absolute inset-x-0 top-0 bottom-[9%] aspect-auto h-[91%] min-h-0 rounded-none")}
                {securityCam && <SecurityCamOverlay />}
              </div>
              <PanelSide side="R" panels={panels} />
              <PanelLines shown={shown} />
              <PhoneCallout active={phoneActive} />
              <div className="px-5 pb-3 md:px-7 md:pb-4 lg:text-center">
                <p className="t-headline">{carName}</p>
              </div>
            </ShowroomStage>
            <PanelStrip keys={keys} panels={panels} onActive={setPhoneActive} />
          </div>
          <TireSheet open={tiresOpen} onOpenChange={setTiresOpen} tires={tires} lowBar={tireAlert.lowBar} />
        </Card>
      </TiltCard>
    );
  }

  return (
    <TiltCard className="h-full">
    <Card
      variant="hero"
      className="h-full [&>header]:absolute [&>header]:top-5 [&>header]:right-5 [&>header]:z-10 [&>header]:mb-0"
      info={info}
    >
      {checks}
      <h2 className="sr-only">Your car right now</h2>
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-4 pr-10 md:gap-5">
          <RingGauge percent={pct} limit={limit} charging={charging} size={116} stroke={9} className="size-[96px] shrink-0 md:size-[116px]" label={`Battery ${Math.round(pct)} percent`}>
            <p className="t-title-1 figure">
              {battery == null ? "–" : Math.round(battery)}
              <span className="unit">%</span>
            </p>
          </RingGauge>
          <div className="min-w-0">
            <p className="t-title-2">{headline}</p>
            <p className="t-subhead mt-1 text-text-2">
              {range == null ? "–" : `${Math.round(range)} km of range`}
              {outside != null && `, ${Math.round(outside)} °C outside`.replace("-", "−")}
            </p>
          </div>
        </div>
        <BatteryPopOut battery={battery} range={range} className="mt-2" />
        <div className={charging ? "mt-2 grid flex-1 items-center gap-4 sm:grid-cols-[1.5fr_1fr]" : "mt-2 flex-1"}>
          {/* Asleep or offline: the drawing dims to 35%. */}
          <div className="hero-car" style={{ opacity: asleep ? 0.35 : 1, transition: "opacity 600ms var(--ease-out)" }}>
            <Car3D
              className="aspect-auto h-[220px] min-h-0 md:h-[250px]"
              percent={pct}
              limit={limit}
              plugged={plug !== "not plugged in"}
              charging={charging}
              label={`${carName}, battery ${Math.round(pct)} percent, ${charging ? "charging" : plug === "not plugged in" ? "not plugged in" : "plugged in"}`}
            />
          </div>
          {charging && (
            <dl className="grid grid-cols-3 gap-3 sm:grid-cols-1 sm:gap-4" aria-label="Charging now">
              <div>
                <dt className="t-footnote text-text-2">Time to full</dt>
                <dd className="t-title-2 figure">{toFull != null && toFull > 0 ? hm(toFull) : "–"}</dd>
              </div>
              <div>
                <dt className="t-footnote text-text-2">Power</dt>
                <dd className="t-title-2 figure">{kw != null ? `${kw} kW` : "–"}</dd>
              </div>
              <div>
                <dt className="t-footnote text-text-2">Range gained</dt>
                <dd className="t-title-2 figure">{kmPerHour != null ? `about ${Math.round(kmPerHour)} km/h` : "–"}</dd>
              </div>
            </dl>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="t-headline">
            {carName}
            {odometer != null && <span className="t-footnote ml-2 font-normal text-text-2">{km(odometer)} km</span>}
          </p>
          {!charging && lastCharge && <p className="t-footnote text-text-2">{lastCharge}</p>}
        </div>
      </div>
    </Card>
    </TiltCard>
  );
}
