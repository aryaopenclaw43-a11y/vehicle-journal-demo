"use client";

import Link from "next/link";
import { useState } from "react";
import { type CommandView, commandViews } from "@/lib/command-centre";
import { useDiscreet } from "@/lib/motion-pref";
import { commandRequest, type Pairing } from "../_remote-api";

export default function CommandRemote() {
  const discreet = useDiscreet();
  const [pair, setPair] = useState<Pairing | null>(null);
  const [code, setCode] = useState("");
  const [zone, setZone] = useState(0);
  const [view, setView] = useState<CommandView>("map");
  const [day, setDay] = useState("");
  const [minute, setMinute] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function submit() {
    setBusy(true);
    setNotice("");
    try {
      if (pair) {
        await commandRequest({ action: "change", ...pair, zone, view });
        setNotice(`Panel ${zone + 1} · ${commandViews[view].title} sent`);
      } else {
        setPair(await commandRequest<Pairing>({ action: "pair", code }));
        setCode("");
        setNotice("Connected");
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The display is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  async function replay(playing: boolean, seek: boolean) {
    if (!pair || !day || busy) return;
    setBusy(true);
    setNotice("");
    try {
      await commandRequest({ action: "replay", ...pair, zone, day, seconds: minute * 60, playing, seek });
      const action = seek ? "Time selected" : playing ? "Play sent" : "Pause sent";
      setNotice(`Panel ${zone + 1} · ${action}`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The display is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  const clock = `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

  return <section className="mx-auto grid max-w-md gap-5 p-5">
    <Link href="/kiosk?face=command" className="inline-flex min-h-11 items-center text-champagne">Command centre</Link>
    <h1 className="t-large-title">TV remote</h1>
    {discreet ? <p>The remote is hidden in Privacy and Demo.</p> : <form className="grid gap-4" onSubmit={(event) => {
      event.preventDefault();
      void submit();
    }}>
      {pair ? <>
        <label className="grid gap-1">Panel
          <select value={zone} onChange={(event) => setZone(Number(event.currentTarget.value))} className="min-h-12 rounded-xl border bg-surface-1 px-3">
            {[0, 1, 2].map((index) => <option key={index} value={index}>Panel {index + 1}</option>)}
          </select>
        </label>
        <label className="grid gap-1">View
          <select value={view} onChange={(event) => setView(event.currentTarget.value as CommandView)} className="min-h-12 rounded-xl border bg-surface-1 px-3">
            {Object.entries(commandViews).map(([key, item]) => <option key={key} value={key}>{item.title}</option>)}
          </select>
        </label>
      </> : <label className="grid gap-1">Four-digit code on the TV
        <input name="code" value={code} onChange={(event) => setCode(event.currentTarget.value.replace(/\D/g, "").slice(0, 4))}
          inputMode="numeric" autoComplete="off" required pattern="[0-9]{4}" className="min-h-12 rounded-xl border bg-surface-1 px-3 text-xl" />
      </label>}
      <button type="submit" disabled={busy} className="min-h-12 rounded-xl border bg-surface-2 px-3">{pair ? "Change panel" : "Pair"}</button>
      {pair && <fieldset className="grid gap-2 rounded-xl border p-3">
        <legend className="px-1 font-medium">Replay on selected panel</legend>
        <label className="grid gap-1">Recorded day
          <input type="date" value={day} onChange={(event) => setDay(event.currentTarget.value)}
            className="min-h-12 min-w-0 rounded-xl border bg-surface-1 px-3" />
        </label>
        <label className="grid gap-1">Replay time <span className="tabular-nums">{clock} Demo region</span>
          <input type="range" min="0" max="1439" value={minute} aria-valuetext={`${clock} Demo region time`}
            onChange={(event) => setMinute(Number(event.currentTarget.value))} className="min-h-11 w-full" />
        </label>
        <div className="grid grid-cols-3 gap-2">
          <button type="button" disabled={!day || busy} onClick={() => void replay(false, true)} className="min-h-11 rounded-xl border px-1 disabled:opacity-50">Go to time</button>
          <button type="button" disabled={!day || busy} onClick={() => void replay(true, false)} className="min-h-11 rounded-xl border px-1 disabled:opacity-50">Play</button>
          <button type="button" disabled={!day || busy} onClick={() => void replay(false, false)} className="min-h-11 rounded-xl border px-1 disabled:opacity-50">Pause</button>
        </div>
      </fieldset>}
      {pair && <button type="button" className="min-h-11" onClick={() => {
        void commandRequest({ action: "close", ...pair }).catch(() => undefined);
        setPair(null);
        setNotice("");
      }}>Forget display</button>}
    </form>}
    <p role="status">{notice}</p>
  </section>;
}
