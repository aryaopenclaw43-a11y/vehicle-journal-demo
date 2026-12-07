"use client";

import { useEffect, useState } from "react";

import { Btn, Card, Switch } from "@/components/kit";
import { setDockOn, useDockOn } from "@/lib/dock-pref";
import { setFreshnessOn, useFreshnessOn } from "@/lib/freshness";
import { setTouch, TOUCHES, tryAllTouches, useTouches } from "@/lib/touches";
import { BatteryGemIcon } from "../../battery/battery-gem";

export function TouchesPanel() {
  const { on, tryUntil } = useTouches();
  const freshOn = useFreshnessOn();
  const dockOn = useDockOn();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!tryUntil) {
      setLeft(null);
      return;
    }
    const tick = () => setLeft(Math.max(0, Math.ceil((tryUntil - Date.now()) / 60_000)));
    tick();
    const t = window.setInterval(tick, 15_000);
    return () => window.clearInterval(t);
  }, [tryUntil]);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {tryUntil ? <Btn onClick={() => tryAllTouches(null)}>Stop trying ({left ?? "…"} min left)</Btn> : <Btn onClick={() => tryAllTouches(10)}>Try all for ten minutes</Btn>}
      </div>
      <Card title="Quick dock">
        <p className="t-subhead text-text-2">A slim set of icons at the right edge on a wide screen: Car, Photos and clips, Autonomy, Themes and Find. Each opens a short list of pages. Today's car picture gets a row of icon shortcuts too. On by default.</p>
        <div className="mt-3 flex min-h-11 items-center justify-between gap-3 text-sm">
          <span>{dockOn ? "On" : "Off"}</span>
          <Switch checked={dockOn} onCheckedChange={setDockOn} aria-label="Quick dock" />
        </div>
      </Card>
      <Card title="Freshness dots">
        <p className="t-subhead text-text-2">A tiny dot in the corner of Home cards: green when the data is from the last 15 minutes, amber up to a day, grey older. Hover or focus it for the time. This is the one mark that is on by default.</p>
        <div className="mt-3 flex min-h-11 items-center justify-between gap-3 text-sm">
          <span>{freshOn ? "On" : "Off"}</span>
          <Switch checked={freshOn} onCheckedChange={setFreshnessOn} aria-label="Freshness dots" />
        </div>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">
        {TOUCHES.map((t) => (
          <Card key={t.id} title={t.label}>
            <div className="relative mb-3 h-16 overflow-hidden rounded-xl bg-surface-2" aria-hidden="true">
              {t.id === "battery-gem" ? (
                <div className="grid h-full place-items-center"><BatteryGemIcon health={100} /></div>
              ) : t.id === "snow-ledges" || t.id === "frost-cards" ? (
                <div className="absolute inset-3 rounded-xl border bg-surface-1" data-weather-preview={t.id}>
                  <span className="card-weather" />
                </div>
              ) : t.id === "horizon" ? (
                <div className="absolute inset-x-0 top-0 h-[2px] bg-white/15">
                  <span className="absolute top-1/2 left-[62%] size-2.5 -translate-y-1/2 rounded-full bg-[#ffd27a] shadow-[0_0_8px_#ffb347]" />
                </div>
              ) : t.id === "security-cam" ? (
                <div className="security-cam-overlay">
                  <span className="security-cam-label">CAM 1 · HOME</span>
                  <span className="security-cam-label">21:34:02 CT</span>
                </div>
              ) : t.id === "own-title-bar" ? (
                <div className="absolute inset-2 overflow-hidden rounded-lg border bg-surface-1">
                  <div className="flex justify-between gap-2 border-b px-2 py-1 text-xs"><span>Model 3 Journal</span><span>Live · Rewind</span></div>
                </div>
              ) : t.id === "seasonal-tab-icon" ? (
                <div className="flex h-full items-center gap-3 px-3">
                  {/* biome-ignore lint/performance/noImgElement: preview the same-origin browser favicon */}
                  <img src="/pwa-icon/season-winter" alt="" width={36} height={36} className="rounded-lg" />
                  <span className="text-xs">Winter tab</span>
                </div>
              ) : t.id === "titlecards" ? (
                <p className="t-serif absolute inset-0 grid place-items-center bg-black text-2xl text-white">Money</p>
              ) : t.id === "vault" ? (
                <div className="absolute inset-0 flex"><span className="w-1/2 border-r-4 border-zinc-500 bg-zinc-800" /><span className="w-1/2 border-l-4 border-zinc-500 bg-zinc-800" /></div>
              ) : (
                <div className="absolute inset-0" style={{ boxShadow: "inset 0 0 28px 4px rgba(217,191,140,0.45)" }} />
              )}
            </div>
            <p className="t-subhead text-text-2">{t.line}</p>
            <div className="mt-3 flex min-h-11 items-center justify-between gap-3 text-sm">
              <span>{on.has(t.id) ? "On" : "Off"}</span>
              <Switch checked={on.has(t.id)} onCheckedChange={(v) => setTouch(t.id, v)} aria-label={t.label} disabled={!!tryUntil} />
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
