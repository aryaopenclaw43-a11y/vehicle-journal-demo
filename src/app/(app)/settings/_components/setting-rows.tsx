"use client";

import { useActionState, useEffect, useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Circle, MapPin, Sparkles } from "lucide-react";
import { toast } from "@/lib/toast";

import { Btn, DatePicker, EditSheet, NumberField, Row, RowMenu, Segmented, SelectMenu, Sheet, Switch } from "@/components/kit";
import { type ThreeQuality, useThreeQuality, writeThreeQuality } from "@/lib/three-pref";
import { InfoButton } from "@/components/kit/info-button";
import { type BadgeMode, useBadgeMode, writeBadgeMode } from "@/lib/badge-mode";
import { useGarageFull, writeGarageFull, useHideAmounts, useLateDimOff, useLiquid, useMotionOff, useDemo, usePrivacy, usePrivacyReset, useSound, useTilt, writeLateDimOff, writeLiquid, writeTilt, writeSound, writeDemo, writeHideAmounts, writeMotionOff, writePrivacy, writePrivacyReset } from "@/lib/motion-pref";
import { useOfflineTelemetry, writeOfflineTelemetry } from "@/lib/motion-pref";
import type { SceneOption } from "@/lib/scenes";
import { cn } from "@/lib/cn";

import { deletePrice, saveOneSetting, savePrice, sendTelegramTest, setPlaceFromCar } from "../actions";
import { setPreference } from "../prefs-actions";
import { setTourSeen } from "../../tour-actions";
import { SoundOptions } from "./sound-options";
import { DemoTour } from "./demo-tour";

/** One setting as a list row: label, current value, chevron. Tapping opens the edit sheet for just that field. */
export function SettingRow({ setting, value, label, display, disabled }: { setting: string; value: unknown; label: string; display: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Row label={<span className="whitespace-normal">{label}</span>} value={display} onClick={disabled ? undefined : () => setOpen(true)} className={disabled ? "pointer-events-none opacity-40" : undefined} />
      <EditSheet setting={setting} value={value} open={open} onOpenChange={setOpen} />
    </>
  );
}

const PSI = 14.5038;

/** The tire alert: shown and typed in the unit chosen under Appearance, saved in bar. */
export function TireAlertRow({ bar, units, label, help }: { bar: number | null; units: "psi" | "bar"; label: string; help?: string }) {
  const [open, setOpen] = useState(false);
  const shown = bar == null ? "not set" : units === "psi" ? `${Math.round(bar * PSI)} psi` : `${bar} bar`;
  return (
    <>
      <Row label={label} value={shown} onClick={() => setOpen(true)} />
      <Sheet open={open} onOpenChange={setOpen} title={label}>
        {open && <TireFields bar={bar} units={units} help={help} onDone={() => setOpen(false)} />}
      </Sheet>
    </>
  );
}
function TireFields({ bar, units, help, onDone }: { bar: number | null; units: "psi" | "bar"; help?: string; onDone: () => void }) {
  const [state, run, pending] = useActionState(saveOneSetting, null);
  const [text, setText] = useState(bar == null ? "" : units === "psi" ? String(Math.round(bar * PSI)) : String(bar));
  const n = Number(text.replace(/[,\s]/g, ""));
  // Stored in bar whatever unit is shown.
  const stored = Number.isFinite(n) ? (units === "psi" ? Math.round((n / PSI) * 100) / 100 : n) : NaN;
  useEffect(() => {
    if (state?.ok) {
      toast.success("Saved");
      onDone();
    }
  }, [state, onDone]);
  return (
    <form action={run} className="flex flex-col gap-4">
      <input type="hidden" name="key" value="tpms_low_bar" />
      <input type="hidden" name="value" value={Number.isFinite(stored) ? String(stored) : ""} />
      <NumberField label="Alert when a tire is below" unit={units} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
      {state && !state.ok && (
        <p role="alert" className="t-footnote text-bad">
          {state.message}
        </p>
      )}
      <p className="t-footnote text-text-3">{help ?? "Recommended cold pressure is 42 psi (2.9 bar)."}</p>
      <div className="flex gap-2">
        <Btn className="flex-1" onClick={onDone}>
          Cancel
        </Btn>
        <Btn type="submit" variant="primary" className="flex-1" disabled={pending}>
          Save
        </Btn>
      </div>
    </form>
  );
}

export type PriceRow = { id: number; price: number; from: string; note: string | null };

/**
 * NRCan labels each weekly price by the Tuesday the week ends, which can be days ahead of today.
 * Show it as "week of" the day the week began (6 days earlier), so no date here is ever in the future.
 */
export function priceWhen(row: PriceRow): { word: string; date: string } {
  if (!row.note?.startsWith("NRCan")) return { word: "since", date: row.from };
  const d = new Date(`${row.from}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 6);
  return { word: "week of", date: d.toISOString().slice(0, 10) };
}
const dollars = (p: number) => `$${p.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;

/** A price row: current value and "since {date}". Tapping opens a sheet with "New price" and "Starting". */
export function PriceRowItem({ kind, label, unit, today, current }: { kind: string; label: string; unit: string; today: string; current: PriceRow | undefined }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Row
        label={label}
        sub={current ? `since ${current.from}${current.note ? ` · ${current.note}` : ""}` : undefined}
        value={current ? `${dollars(current.price)} ${unit.replace("$ ", "")}` : "Not set"}
        onClick={() => setOpen(true)}
      />
      <Sheet open={open} onOpenChange={setOpen} title={label}>
        {open && <PriceFields kind={kind} unit={unit} today={today} onDone={() => setOpen(false)} />}
      </Sheet>
    </>
  );
}
function PriceFields({ kind, unit, today, onDone }: { kind: string; unit: string; today: string; onDone: () => void }) {
  const [state, run, pending] = useActionState(savePrice, null);
  const [from, setFrom] = useState(today);
  useEffect(() => {
    if (state?.ok) {
      toast.success("Saved");
      onDone();
    }
  }, [state, onDone]);
  return (
    <form action={run} className="flex flex-col gap-4">
      <input type="hidden" name="kind" value={kind} />
      <NumberField label="New price" unit={unit.replace("$ ", "$ ")} name="price" required autoFocus />
      <DatePicker label="Starting" name="from" value={from} onChange={setFrom} />
      {state && !state.ok && (
        <p role="alert" className="t-footnote text-bad">
          {state.message}
        </p>
      )}
      <div className="flex gap-2">
        <Btn className="flex-1" onClick={onDone}>
          Cancel
        </Btn>
        <Btn type="submit" variant="primary" className="flex-1" disabled={pending}>
          Add price
        </Btn>
      </div>
    </form>
  );
}

/** An earlier price, with a "…" menu to remove it (asks first). */
export function EarlierPrice({ row, unit }: { row: PriceRow; unit: string }) {
  const [, start] = useTransition();
  const remove = () =>
    start(async () => {
      const fd = new FormData();
      fd.set("id", String(row.id));
      const r = await deletePrice(null, fd);
      if (r?.ok) toast.success("Removed");
      else toast.error(r?.message ?? "Couldn't remove it.");
    });
  return <Row label={`${priceWhen(row).word === "week of" ? "Week of" : "From"} ${priceWhen(row).date}`} value={`${dollars(row.price)} ${unit.replace("$ ", "")}`} right={<RowMenu label={`the price from ${row.from}`} onDelete={remove} />} className="pr-1" />;
}

/** "Set home to where the car is": the main way to set a place. */
export function PlaceButton({ which }: { which: "home" | "school" }) {
  const [pending, start] = useTransition();
  return (
    <Btn
      variant="primary"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const fd = new FormData();
          fd.set("which", which);
          const r = await setPlaceFromCar(null, fd);
          if (r?.ok) toast.success(r.message);
          else toast.error(r?.message ?? "Couldn't save.");
        })
      }
    >
      <MapPin aria-hidden />
      {pending ? "Saving" : `Set ${which} to where the car is`}
    </Btn>
  );
}

export function TelegramButton() {
  const [pending, start] = useTransition();
  return (
    <Btn
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await sendTelegramTest(null);
          if (r?.ok) toast.success(r.message);
          else toast.error(r?.message ?? "Couldn't send.");
        })
      }
    >
      {pending ? "Sending" : "Send a test message"}
    </Btn>
  );
}

/** Appearance and tire-pressure units, kept in cookies. */
export function PrefMenu({ name, value, options, label }: { name: "theme" | "units" | "accent" | "text"; value: string; options: { value: string; label: string }[]; label: string }) {
  const [v, setV] = useState(value);
  const [, start] = useTransition();
  return (
    <SelectMenu
      label={label}
      value={v}
      options={options}
      align="end"
      onChange={(next) => {
        setV(next);
        start(async () => {
          await setPreference(name, next);
          toast.success("Saved");
        });
      }}
    />
  );
}

export function SceneRows({
  value,
  autoLabel,
  autoReason,
  options,
  phoneMotion,
  matchAccent,
}: {
  value: string;
  autoLabel?: string;
  autoReason?: string;
  options: SceneOption[];
  phoneMotion: boolean;
  matchAccent: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const label = options.find((option) => option.id === value)?.label;

  function close() {
    setOpen(false);
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-row="scene-picker"]')?.focus());
  }

  function save(name: "scene" | "scene-phone-motion" | "scene-accent", next: string) {
    start(async () => {
      try {
        if (!await setPreference(name, next)) {
          toast.error("This scene is unavailable");
          return;
        }
        if (name === "scene") close();
        toast.success("Saved");
      } catch {
        toast.error("Could not save the setting");
      }
    });
  }

  return (
    <>
      <div className="relative">
        <Row
          label="Scene"
          value={autoLabel ? `Auto · ${autoLabel}` : label}
          dataRow="scene-picker"
          onClick={() => setOpen(true)}
          className={cn("last:after:block", autoReason && "pr-15")}
        />
        {autoReason && (
          <div className="absolute inset-y-0 right-2 flex items-center">
            <InfoButton title="Automatic Scene">{autoReason}</InfoButton>
          </div>
        )}
      </div>
      <Row
        label="Full motion on phone"
        wrap
        right={<Switch aria-label="Full motion on phone" checked={phoneMotion} disabled={pending} onCheckedChange={(on) => save("scene-phone-motion", on ? "on" : "off")} />}
      />
      <Row
        label="Match accent to scene"
        wrap
        right={<Switch aria-label="Match accent to scene" checked={matchAccent} disabled={pending} onCheckedChange={(on) => save("scene-accent", on ? "on" : "off")} />}
      />
      {open && (
        <Sheet open onOpenChange={(next) => { if (!next) close(); }} title="Scene">
          <div className="grid grid-cols-2 gap-3 px-0.5 py-1" aria-busy={pending}>
            {options.map(({ id, label, preview, focus }) => {
              const Icon = id === "auto" ? Sparkles : Circle;
              return (
                <button
                  type="button"
                  key={id}
                  aria-pressed={id === value}
                  disabled={pending}
                  onClick={() => id === value ? close() : save("scene", id)}
                  className={cn(
                    "press grid min-h-11 content-start gap-1.5 rounded-xl bg-surface-2 p-1.5 text-left hover:bg-surface-3",
                    id === value && "ring-2 ring-champagne",
                  )}
                >
                  {preview ? (
                    // biome-ignore lint/performance/noImgElement: pre-optimized local thumbnail
                    <img src={preview} alt="" loading="lazy" className="aspect-video w-full rounded-lg object-cover" style={{ objectPosition: focus }} />
                  ) : (
                    <span className="grid aspect-video place-items-center rounded-lg bg-surface-3 text-text-2">
                      <Icon size={22} aria-hidden />
                    </span>
                  )}
                  <span className="t-subhead px-1 pb-0.5">{label}</span>
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
    </>
  );
}

/** These display switches live in localStorage in this browser. */
export function ReplayTour() {
  const router = useRouter();
  return (
    <Row
      label="First-time tour"
      sub="Five short tips that point at the main parts"
      right={
        <Btn
          onClick={async () => {
            await setTourSeen(false);
            router.push("/");
          }}
        >
          Replay
        </Btn>
      }
      chevron={false}
    />
  );
}

export function DisplaySwitches() {
  const motionOff = useMotionOff();
  const hidden = useHideAmounts();
  const privacy = usePrivacy();
  const offlineTelemetry = useOfflineTelemetry();
  const demo = useDemo();
  const reset = usePrivacyReset();
  const sound = useSound();
  const badgeMode = useBadgeMode();
  const liquid = useLiquid();
  const lateOff = useLateDimOff();
  const tilt = useTilt();
  const garageFull = useGarageFull();
  const threeQuality = useThreeQuality();
  return (
    <>
      <Row
        label="3D rooms"
        sub="The walk-in Garage, the Cabin, Anatomy and the turntable. Auto uses the lighter setting on a phone. Low is the lightest; Off keeps the pictures only"
        right={
          <Segmented<ThreeQuality>
            label="3D rooms"
            value={threeQuality}
            onChange={(q) => (writeThreeQuality(q), toast.success("Saved"))}
            options={[{ value: "auto", label: "Auto" }, { value: "high", label: "High" }, { value: "low", label: "Low" }, { value: "off", label: "Off" }]}
            className="w-60"
          />
        }
        chevron={false}
      />
      <Row
        label="Garage grows with payoff"
        sub="The walk-in Garage starts bare and gains its bench, shelf, gauges, floor, map table and plaque as the car is paid off. Off shows the full garage at once"
        right={<Switch aria-label="Garage grows with payoff" checked={!garageFull} onCheckedChange={(on) => (writeGarageFull(!on), toast.success("Saved"))} />}
        chevron={false}
      />
      <Row
        label="Liquid battery gauge"
        sub="Shows the battery as a glass capsule of liquid, with bubbles while charging, instead of the ring"
        right={<Switch aria-label="Liquid battery gauge" checked={liquid} onCheckedChange={(on) => (writeLiquid(on), toast.success("Saved"))} />}
        chevron={false}
      />
      <Row
        label="Late-evening dim"
        sub="In the night appearance, after 10 p.m. the page dims a further 10% and whites warm slightly"
        right={<Switch aria-label="Late-evening dim" checked={!lateOff} onCheckedChange={(on) => (writeLateDimOff(!on), toast.success("Saved"))} />}
        chevron={false}
      />
      <Row
        label="Tilt to look"
        sub="On a phone, tilting it moves the car and panels a few pixels for depth. Off with reduced motion."
        right={<Switch aria-label="Tilt to look" checked={tilt} onCheckedChange={(on) => (writeTilt(on), toast.success("Saved"))} />}
        chevron={false}
      />
      <Row
        label="Background motion"
        sub="Light drifting behind the page, the mouse glow and the car tilt"
        right={
          <Switch
            aria-label="Background motion"
            checked={!motionOff}
            onCheckedChange={(on) => {
              writeMotionOff(!on);
              toast.success("Saved");
            }}
          />
        }
        chevron={false}
      />
      <Row
        label="Sounds"
        sub="Play enabled events at your chosen volume. Off by default. A supported phone can still give a light vibration."
        right={<Switch aria-label="Sounds" checked={sound} onCheckedChange={(on) => (writeSound(on), on && toast.success("Sounds on"))} />}
        chevron={false}
      />
      <SoundOptions />
      <Row label="App icon badge" sub="Shown on supported installed apps while the Journal is open. Privacy and Demo clear the badge." chevron={false}
        right={<Segmented<BadgeMode> label="App icon badge" value={badgeMode} onChange={writeBadgeMode}
          options={[{ value: "battery", label: "Battery" }, { value: "attention", label: "Attention" }, { value: "off", label: "Off" }]} />} />
      <Row
        label="Hide amounts"
        sub="Masks marked amounts on screen. Exports and downloaded files still contain their original values."
        right={
          <Switch
            aria-label="Hide amounts"
            checked={hidden}
            onCheckedChange={(on) => {
              writeHideAmounts(on);
              toast.success("Saved");
            }}
          />
        }
        chevron={false}
      />
      <Row
        label="Privacy mode"
        sub="Hides marked maps, amounts and personal details on screen. The original records are still sent to this browser."
        right={<Switch aria-label="Privacy mode" checked={privacy} onCheckedChange={(on) => (writePrivacy(on), toast.success("Saved"))} />}
        chevron={false}
      />
      <Row
        label="Private presentation"
        sub="Optional: the server sends only battery and range to this browser while it is on. Opens a separate presentation; does not replace sign-in."
        right={<a href="/presentation" className="inline-flex min-h-11 items-center rounded-full border px-3 text-sm">Preview</a>}
        chevron={false}
      />
      <Row
        label="Save last reading on this device"
        sub="Allows the offline screen to show the last battery, range and time. Privacy and Demo clear the saved reading."
        right={<Switch aria-label="Save last reading on this device" checked={offlineTelemetry} onCheckedChange={writeOfflineTelemetry} />}
        chevron={false}
      />
      <Row
        label="Demo mode"
        sub="For showing the dashboard: amounts are scaled, place names become Home, Work and Place 3, maps and notes are hidden, and nothing can be saved. Ends when the browser is closed"
        right={<Switch aria-label="Demo mode" checked={demo} onCheckedChange={(on) => (writeDemo(on), toast.success(on ? "Demo mode is on" : "Saved"))} />}
      />
      <Row label="Guided Demo" sub="Show six Journal views with sample data." right={<DemoTour />} chevron={false} />
      <Row
        label="Turn privacy mode off after reload"
        sub="When on, privacy mode ends the next time the page is loaded, so it is never left on by mistake"
        right={<Switch aria-label="Turn privacy mode off after reload" checked={reset} onCheckedChange={(on) => (writePrivacyReset(on), toast.success("Saved"))} />}
        chevron={false}
      />
    </>
  );
}

/** An on/off setting as a switch row. Saves right away with a quiet "Saved". */
export function SettingSwitch({ setting, value, label, help }: { setting: string; value: boolean; label: string; help?: string }) {
  const [on, setOn] = useState(value);
  const [pending, start] = useTransition();
  return (
    <Row
      label={<span className="whitespace-normal">{label}</span>}
      sub={help ? <span className="whitespace-normal">{help}</span> : undefined}
      right={
        <Switch
          aria-label={label}
          checked={on}
          disabled={pending}
          onCheckedChange={(next) => {
            setOn(next);
            start(async () => {
              const fd = new FormData();
              fd.set("key", setting);
              fd.set("value", String(next));
              const r = await saveOneSetting(null, fd);
              if (r?.ok) toast.success("Saved");
              else {
                setOn(!next);
                toast.error(r?.message ?? "Couldn't save.");
              }
            });
          }}
        />
      }
      chevron={false}
    />
  );
}
