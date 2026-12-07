"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CarFront, Play, Route, ScanLine, Wrench } from "lucide-react";
import { useEffect, useState } from "react";

import { Btn, Card, Sheet } from "@/components/kit";
import { useFeed } from "@/components/live/feed-status";
import { useLive } from "@/components/live/live-provider";
import { SecurityCamOverlay, useSecurityCam } from "@/components/views/security-cam";
import { num } from "@/lib/car";
import { RULE_CONDITIONS } from "@/lib/house-rules";
import { DEFAULT_WORLD, journalTheme } from "@/lib/journal-themes";
import { useDiscreet } from "@/lib/motion-pref";
import { useWorld } from "@/lib/worlds";

import { PressureGrid, type SavedPressures, useTirePressures } from "./pressure-grid";
import { useHouseRuleAttention } from "./house-rules";
import { BatteryPopOut } from "./battery-pop-out";
import { CarShortcuts } from "./car-shortcuts";
import { HomeFeatures } from "./feature-cards";
import { XrayCar } from "@/components/xray/xray-car";

type Props = {
  battery: number | null;
  range: number | null;
  savedLabel: string | null;
  drive: { id: number; departure: string; label: string; minutes: number | null; path: string | null } | null;
  service: { label: string; dueText: string } | null;
  alert: { title: string; href?: string } | null;
  pressures: SavedPressures;
  units: "bar" | "psi";
  tireTool: boolean;
};

function HomePhoto({ theme }: { theme: string }) {
  const securityCam = useSecurityCam();
  const src = `/views/home-themes/${theme}.webp`;
  const [picture, setPicture] = useState({ shown: src, previous: null as string | null });
  const shown = picture.shown;
  useEffect(() => {
    if (shown === src) return;
    const image = new Image();
    image.src = src;
    let cancelled = false;
    void image.decode().then(() => { if (!cancelled) {
      const still = document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
      setPicture((current) => ({ shown: src, previous: still ? null : current.shown }));
    } }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [shown, src]);

  return <div className="today-photo" data-security-cam-frame={securityCam || undefined}>
    {picture.previous && <img src={picture.previous} alt="" width={800} height={360} />}
    <img className={picture.previous ? "today-photo-transition" : undefined} key={shown} src={shown} alt="" fetchPriority="high" width={800} height={360}
      onAnimationEnd={() => setPicture((current) => current.shown === shown && current.previous ? { shown, previous: null } : current)} />
    {securityCam && <SecurityCamOverlay />}
  </div>;
}

export function TodayHome({ battery, range, savedLabel, drive, service, alert, pressures, units, tireTool }: Props) {
  const router = useRouter();
  const { snap } = useLive();
  const feed = useFeed();
  const [tiresOpen, setTiresOpen] = useState(false);
  const discreet = useDiscreet();
  const houseRules = useHouseRuleAttention();
  const theme = journalTheme(useWorld())?.id ?? DEFAULT_WORLD;
  const value = (key: string) => snap?.values[key]?.value;
  const liveBattery = num(value("battery_level"));
  const liveRange = num(value("rated_battery_range_km"));
  const charge = liveBattery ?? battery;
  const distance = liveRange ?? range;
  const state = value("state");
  const driving = feed.kind === "live" && state === "driving";
  const stateText = feed.kind !== "live" ? null : state === "charging" ? "Charging" : driving ? "Driving" : state === "parked" || (state === "online" && value("shift_state") === "P") ? "Parked" : null;
  const hasLiveReadings = feed.kind === "live" && (liveBattery != null || liveRange != null);
  const caption = charge == null && distance == null ? "No reading yet"
    : hasLiveReadings ? "Live reading"
      : savedLabel ? `Saved · ${savedLabel}`
        : feed.kind === "saved" ? feed.text : "Waiting for a reading";
  const driveHref = driving && !discreet ? "/?view=seat" : drive ? `/drives/${drive.id}${discreet ? "" : "?play=1"}#replay` : "/drives";
  const driveAction = driving && !discreet ? "View current drive" : drive ? discreet ? "Open drive details" : "Play drive" : "Open drive history";
  const pressure = useTirePressures(pressures, units);

  return <section className="today-panel" aria-labelledby="today-title">
    <h1 id="today-title" className="t-serif today-title">Today</h1>
    <div className="today-hero relative">
      <div className="today-heading">
        <div className="flex items-center gap-3">
          <CarFront className="size-8 shrink-0 text-[var(--accent)]" aria-hidden />
          <h2 className="text-xl font-semibold md:text-3xl">{stateText ?? "Car readings"}</h2>
        </div>
        <p className="mt-1 text-sm text-text-2">{caption}</p>
        <dl className="today-metrics">
          <div><dt>Battery</dt><dd>{charge == null ? "—" : `${Math.round(charge)}%`}</dd></div>
          <div><dt>Rated range</dt><dd>{distance == null ? "—" : <>{Math.round(distance)} <span>km</span></>}</dd></div>
        </dl>
        <BatteryPopOut battery={charge} range={distance} note={caption} className="mt-3" />
      </div>
      <HomePhoto theme={theme} />
      <CarShortcuts />
    </div>
    {alert && <div className="flex min-h-11 items-center gap-3 rounded-xl border border-warn/40 bg-surface-1 px-4 py-2 text-sm">
      <AlertTriangle size={18} className="shrink-0 text-warn" aria-hidden />
      <span><strong className="text-warn">Needs attention</strong> · {alert.title}</span>
      {alert.href?.startsWith("/") && <Link className="ml-auto inline-flex min-h-11 shrink-0 items-center text-champagne" href={alert.href}>View</Link>}
    </div>}
    {houseRules.length > 0 && <section className="rounded-xl border bg-surface-1 px-4 py-2 text-sm" aria-label="Needs attention from House rules">
      <ul>{houseRules.map((rule) => <li key={rule.id} className="flex min-h-11 items-center justify-between gap-3">
        <span>{RULE_CONDITIONS[rule.condition]}</span>
        <Link href="/settings/house-rules" className="inline-flex min-h-11 shrink-0 items-center text-champagne">House rules</Link>
      </li>)}</ul>
    </section>}
    {!discreet && <Link href="/money/week-review" className="inline-flex min-h-11 w-fit items-center rounded-xl border bg-surface-1 px-3 text-sm text-champagne">Close the week</Link>}
    <div className="today-glance">
    <Card title="See-through car" className="today-card today-xray" footer={<Link href="/car" className="inline-flex min-h-11 items-center gap-1 text-sm text-champagne"><ScanLine size={16} aria-hidden />Open the Car page</Link>}>
      <XrayCar fallback={{ battery: charge, range: distance }} />
      <p className="mt-2 text-sm text-text-2">The battery cells fill to the charge. Select a part to open it.</p>
    </Card>
    <div className="today-pair">
      <Card title={driving && !discreet ? "Current drive" : "Last drive"} className="today-card">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div>
            {drive && !driving
              ? <><p className="text-2xl font-semibold tabular-nums">{drive.minutes == null ? "—" : `${drive.minutes} min`}</p>
                <time dateTime={drive.departure} className="text-sm text-text-2">{drive.label}</time></>
              : <p className="text-sm text-text-2">{driving ? discreet ? "A drive is in progress" : "Live from the car" : "No completed drives yet"}</p>}
          </div>
          {!discreet && !driving && drive?.path ? <svg data-private viewBox="0 0 96 60" className="h-[60px] w-24 text-[var(--accent)]" aria-hidden>
            <path d={drive.path} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          </svg> : <Route size={36} className="text-text-2" aria-hidden />}
        </div>
        <Btn asChild variant="primary" className="mt-4">
          <Link href={driveHref}>{drive && !driving && !discreet && <Play size={16} aria-hidden />}{driveAction}</Link>
        </Btn>
      </Card>
      <Card title="Car care" className="today-card">
        <div className="today-care">
          <button type="button" aria-haspopup="dialog" onClick={() => setTiresOpen(true)} className="group rounded-xl p-2 text-left hover:bg-surface-2">
            <span className="block min-h-6 font-semibold group-hover:underline">Tire pressures</span>
            <PressureGrid rows={pressure.rows} />
          </button>
          <Link href="/car/service" className="flex min-h-11 items-center gap-2 rounded-xl p-2 hover:bg-surface-2">
            <Wrench size={19} className="shrink-0 text-text-2" aria-hidden />
            <span><strong className="block">Next service</strong>
              <span className="block text-sm text-text-2">{service ? service.label : "No service due recorded"}</span>
              {service?.dueText && <span className="block text-sm text-text-2">{service.dueText}</span>}
            </span>
          </Link>
        </div>
      </Card>
    </div>
    </div>
    <HomeFeatures />
    <Sheet open={tiresOpen || tireTool} onOpenChange={(open) => {
      setTiresOpen(open);
      if (!open && tireTool) router.replace("/?view=today", { scroll: false });
    }} title="Tire pressures">
      <p className="mb-3 text-sm text-text-2">{pressure.caption}</p>
      <dl>{pressure.rows.map(({ id, label, value }) => <div key={id} className="flex justify-between border-b py-3">
        <dt>{label}</dt><dd className="tabular-nums">{value}</dd>
      </div>)}</dl>
      <Link className="inline-flex min-h-11 items-center text-champagne" href="/car/tires" onClick={() => setTiresOpen(false)}>Tire records</Link>
    </Sheet>
  </section>;
}
