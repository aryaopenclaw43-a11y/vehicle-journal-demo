"use client";

import { useState } from "react";

import { Btn } from "@/components/kit/button";
import { Switch } from "@/components/kit/switch";
import { previewSound } from "@/lib/feedback";
import { saveSoundSettings, SOUND_EVENTS, useSoundSettings } from "@/lib/sound-settings";

export function SoundOptions() {
  const settings = useSoundSettings();
  const [message, setMessage] = useState("");
  function save(next: typeof settings) {
    setMessage(saveSoundSettings(next) ? "" : "This browser couldn’t save sound settings.");
  }
  return (
    <details className="border-b border-separator px-4 py-2">
      <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">Sound controls</summary>
      <div className="grid gap-3 pb-3">
        <label className="grid gap-1 text-sm">
          <span>Sound volume · {settings.volume}%</span>
          <input type="range" aria-label="Sound volume" className="h-11 max-w-64" min={0} max={100} step={5} value={settings.volume}
            onChange={(event) => save({ ...settings, volume: Number(event.currentTarget.value) })} />
        </label>
        <ul className="grid gap-1">
          {SOUND_EVENTS.map(({ id, label }) => (
            <li key={id} className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-2 px-3">
              <span className="flex-1 text-sm">{label}</span>
              <Btn className="px-3 text-sm" aria-label={`Preview ${label.toLowerCase()}`} onClick={() => {
                setMessage(previewSound(id, settings.volume) ? `Previewed ${label.toLowerCase()}.` : settings.volume === 0 ? "Raise the volume to preview." : "Audio is unavailable in this browser.");
              }}>Preview</Btn>
              <Switch aria-label={`${label} sound`} checked={!settings.muted.includes(id)} onCheckedChange={(enabled) => {
                save({ ...settings, muted: enabled ? settings.muted.filter((muted) => muted !== id) : [...settings.muted, id] });
              }} />
            </li>
          ))}
        </ul>
        {message && <p role="status" className="text-sm text-text-2">{message}</p>}
      </div>
    </details>
  );
}
