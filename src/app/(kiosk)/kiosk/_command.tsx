"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { type CommandReplay, type CommandView, commandViews, defaultZones, type PanelCommand, REPLAY_READY, REPLAY_STATE } from "@/lib/command-centre";
import { FacePicker } from "./_faces";
import { commandRequest, type Pairing } from "./_remote-api";

type DisplayPair = Pairing & { code: string };
type Update = { paired: boolean; changes: Record<string, PanelCommand> };
type Readings = {
  battery: number | null;
  range: number | null;
  clock: string;
  status: string;
  today: { km: number; kwh: number } | null;
  dim: boolean;
  lateDim: boolean;
  motion: boolean;
  drift: { x: number; y: number };
};

function ZoneFrame({ path, title, replay }: { path: string; title: string; replay?: CommandReplay }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const sendReplay = useEffectEvent(() => {
    if (replay) frame.current?.contentWindow?.postMessage({ type: REPLAY_STATE, ...replay }, location.origin);
  });
  useEffect(() => {
    const ready = (event: MessageEvent) => {
      if (event.origin === location.origin && event.source === frame.current?.contentWindow && event.data?.type === REPLAY_READY) sendReplay();
    };
    window.addEventListener("message", ready);
    return () => window.removeEventListener("message", ready);
  }, []);
  useEffect(() => {
    if (replay) sendReplay();
  }, [replay]);
  return <iframe ref={frame} title={title} src={path} className="h-[min(65dvh,720px)] min-h-72 w-full rounded-b-2xl border-0" />;
}

export function CommandCentre({ readings, discreet }: { readings: Readings; discreet: boolean }) {
  const [zones, setZones] = useState<{ view: CommandView; replay?: CommandReplay }[]>(() => defaultZones.map((view) => ({ view })));
  const [control, setControl] = useState<DisplayPair | null>(null);
  const [paired, setPaired] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const selectors = useRef<(HTMLSelectElement | null)[]>([]);
  const last = useRef(0);

  useEffect(() => {
    if (!control || discreet) return;
    const abort = new AbortController();
    let timer = 0;
    async function poll() {
      try {
        const update = await commandRequest<Update>({ action: "read", ...control }, abort.signal);
        if (abort.signal.aborted) return;
        setPaired(update.paired);
        const commands = Object.entries(update.changes).filter(([, change]) => change.revision > last.current);
        if (commands.length) {
          last.current = Math.max(...commands.map(([, change]) => change.revision));
          setZones((current) => current.map((view, index) => commands.find(([zone]) => Number(zone) === index)?.[1] ?? view));
          window.dispatchEvent(new Event("journal-kiosk-wake"));
        }
        timer = window.setTimeout(() => void poll(), 1_000);
      } catch (error) {
        if (abort.signal.aborted) return;
        setNotice(error instanceof Error ? error.message : "Remote control disconnected.");
        setControl(null);
        setPaired(false);
      }
    }
    void poll();
    return () => {
      abort.abort();
      window.clearTimeout(timer);
      void commandRequest({ action: "close", ...control }).catch(() => undefined);
    };
  }, [control, discreet]);

  async function startPairing() {
    setPending(true);
    setNotice("");
    try {
      last.current = 0;
      setPaired(false);
      setControl(await commandRequest<DisplayPair>({ action: "create" }));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not start pairing.");
    } finally {
      setPending(false);
    }
  }

  const { battery, range, today, status, clock, dim, lateDim, drift, motion } = readings;
  return <section aria-label="TV command centre" className="relative grid min-h-dvh content-start gap-5 overflow-hidden p-5 pb-28"
    style={{ filter: dim || lateDim ? `brightness(${lateDim ? 0.35 : 0.55})` : undefined }}>
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="t-large-title">Command centre</h1>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xl tabular-nums">{clock}</span>
        {!discreet && (control
          ? <><span role="status">{paired ? "Remote connected" : `Pairing code ${control.code}`}</span>
            <button type="button" className="min-h-11 rounded-xl border px-3" onClick={() => { setControl(null); setPaired(false); }}>Disconnect remote</button></>
          : <button type="button" disabled={pending} className="min-h-11 rounded-xl border px-3" onClick={() => void startPairing()}>Pair a phone</button>)}
        <Link href="/kiosk/remote" className="inline-flex min-h-11 items-center rounded-xl border px-3">Remote</Link>
        <Link href="/" className="inline-flex min-h-11 items-center rounded-xl border px-3">Journal</Link>
      </div>
    </header>
    {notice && !discreet && <p role="status">{notice}</p>}
    <div className="grid gap-4 xl:grid-cols-3"
      style={motion ? { transform: `translate(${drift.x / 4}px, ${drift.y / 4}px)`, transition: "transform 4s ease" } : undefined}>
      {zones.map(({ view, replay }, index) => {
        const { title, path } = commandViews[view];
        return <section key={index} aria-label={`Panel ${index + 1}`} className="flex min-w-0 flex-col rounded-2xl border bg-surface-1">
          <label className="flex items-center justify-between gap-2 border-b px-4 text-lg">
            Panel {index + 1}
            <select ref={(element) => { selectors.current[index] = element; }} value={view}
              className="min-h-12 max-w-full rounded-xl bg-surface-1 px-2"
              onChange={(event) => {
                const selected = event.currentTarget.value as CommandView;
                setZones((current) => current.map((old, i) => i === index ? { view: selected } : old));
              }}
              onKeyDown={(event) => {
                if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
                const next = index + (event.key === "ArrowLeft" ? -1 : 1);
                if (!selectors.current[next]) return;
                event.preventDefault();
                selectors.current[next]?.focus();
              }}>
              {Object.entries(commandViews).map(([key, item]) => <option key={key} value={key}>{item.title}</option>)}
            </select>
          </label>
          {view === "showroom" && <div className="grid min-h-56 flex-1 place-items-center p-3">
            <img src="/views/showroom/rear-three-quarter-720.webp" alt="Model 3 in the Showroom" className="w-full rounded-xl object-contain" />
          </div>}
          {view === "today" && <div className="grid flex-1 content-center gap-3 p-5">
            <p className="text-6xl font-semibold text-champagne">{battery === null ? "—" : `${Math.round(battery)}%`}</p>
            <p className="text-2xl">{status}{range !== null && ` · ${Math.round(range)} km range`}</p>
            {today && !discreet && <p className="text-xl text-text-2">Today · {today.km.toFixed(1)} km driven · {today.kwh.toFixed(1)} kWh charged</p>}
          </div>}
          {path && (discreet ? <p className="p-5 text-lg">This view is hidden in Privacy and Demo.</p>
            : <ZoneFrame key={view} title={`Panel ${index + 1} · ${title}`} path={view === "map" ? `${path}&commandReplay=1` : path} replay={replay} />)}
        </section>;
      })}
    </div>
    <FacePicker face="command" />
  </section>;
}
