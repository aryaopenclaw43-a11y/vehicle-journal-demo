"use client";

import { useState } from "react";

import { type Condition, type HouseRule, newRule, RULE_CONDITIONS, RULE_LIMIT, type RuleAction } from "@/lib/house-rules";

import { saveHouseRules, useHouseRules } from "../../_components/house-rules";

const inputClass = "min-h-11 w-full rounded-lg border bg-surface-2 px-2";
const buttonClass = "min-h-11 rounded-lg border px-3 text-sm disabled:opacity-50";

export function HouseRulesPanel() {
  const saved = useHouseRules();
  const [draft, setDraft] = useState<HouseRule[] | null>(null);
  const [status, setStatus] = useState("");
  const rules = draft ?? saved;
  const edit = (id: string, patch: Partial<HouseRule>) => setDraft(rules.map((rule) => rule.id === id ? { ...rule, ...patch } : rule));

  async function allowNotifications() {
    if (typeof Notification === "undefined") {
      setStatus("Desktop notifications are unavailable in this browser.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setStatus(permission === "granted" ? "Desktop notifications allowed." : "Desktop notifications were not allowed.");
    } catch {
      setStatus("Desktop notifications are unavailable in this browser.");
    }
  }

  return <form className="grid gap-4" onSubmit={(event) => {
    event.preventDefault();
    if (saveHouseRules(rules)) { setDraft(null); setStatus("House rules saved in this browser."); }
    else setStatus("Browser storage is unavailable. Your edits are still here.");
  }}>
    <p className="text-sm text-text-2">Rules are off until enabled. Alerts work while the Journal is open on this device. Sounds follow your Appearance and motion setting. Night rules use Demo region time and end at 6 a.m.</p>
    {rules.map((rule, index) => <fieldset key={rule.id} className="grid min-w-0 gap-3 rounded-xl border bg-surface-1 p-3">
      <legend className="px-1 text-sm font-semibold">{`Rule ${index + 1}`}</legend>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={rule.enabled} onChange={(event) => edit(rule.id, { enabled: event.currentTarget.checked })} /> Enabled
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm">When
          <select className={inputClass} value={rule.condition} onChange={(event) => edit(rule.id, { condition: event.currentTarget.value as Condition })}>
            {Object.entries(RULE_CONDITIONS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm">Then
          <select className={inputClass} value={rule.action} onChange={(event) => edit(rule.id, { action: event.currentTarget.value as RuleAction })}>
            <option value="attention">Show in Needs attention</option><option value="desktop">Desktop notification</option><option value="sound">Play a sound</option>
          </select>
        </label>
        {rule.condition === "low-night" && <label className="grid min-w-0 gap-1 text-sm">Battery below (%)
          <input className={inputClass} type="number" min={1} max={100} required value={Number.isNaN(rule.threshold) ? "" : rule.threshold} onChange={(event) => edit(rule.id, { threshold: event.currentTarget.valueAsNumber })} />
        </label>}
        {(rule.condition === "low-night" || rule.condition === "unlocked-night") && <label className="grid min-w-0 gap-1 text-sm">From
          <select className={inputClass} value={rule.startHour} onChange={(event) => edit(rule.id, { startHour: Number(event.currentTarget.value) })}>
            {Array.from({ length: 24 }, (_, hour) => <option key={hour} value={hour}>{hour % 12 || 12}:00 {hour < 12 ? "a.m." : "p.m."}</option>)}
          </select>
        </label>}
      </div>
      <button type="button" className={`${buttonClass} justify-self-start`} aria-label={`Remove rule ${index + 1}`} onClick={() => setDraft(rules.filter(({ id }) => id !== rule.id))}>Remove rule</button>
    </fieldset>)}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={buttonClass} disabled={rules.length >= RULE_LIMIT}
        onClick={() => setDraft([...rules, newRule(crypto.randomUUID())])}>Add rule</button>
      <button type="submit" className={`${buttonClass} bg-surface-2`} disabled={!draft}>Save rules</button>
      {rules.some((rule) => rule.action === "desktop") && <button type="button" className={buttonClass} onClick={() => { void allowNotifications(); }}>Allow desktop alerts</button>}
    </div>
    <p role="status" className="text-sm text-text-2">{status}</p>
  </form>;
}
