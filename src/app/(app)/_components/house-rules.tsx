"use client";

import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { useLive } from "@/components/live/live-provider";
import { tone } from "@/lib/feedback";
import { type HouseRule, matchRule, parseRules, RULE_CONDITIONS, STARTER_RULES } from "@/lib/house-rules";
import { useDiscreet } from "@/lib/motion-pref";

const RULE_KEY = "journal.house-rules";
const EVENT = "journal-house-rules";
const TIMEZONE = "UTC";
const localDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit",
});
const hourAt = new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, hour: "numeric", hourCycle: "h23" });
const RuleAttention = createContext<HouseRule[]>([]);
const NO_NOTICES: HouseRule[] = [];

function subscribe(notify: () => void) {
  window.addEventListener(EVENT, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(EVENT, notify);
    window.removeEventListener("storage", notify);
  };
}
function read() {
  try { return localStorage.getItem(RULE_KEY) ?? ""; }
  catch { return ""; }
}
export function useHouseRules() {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  return useMemo(() => raw ? parseRules(raw) : STARTER_RULES, [raw]);
}
export function saveHouseRules(rules: HouseRule[]) {
  try {
    localStorage.setItem(RULE_KEY, JSON.stringify(rules));
    window.dispatchEvent(new Event(EVENT));
    return true;
  } catch {
    return false;
  }
}
export function useHouseRuleAttention() {
  return useContext(RuleAttention);
}

export function HouseRules({ children, rain, forecastDay, enabled }: {
  children: ReactNode; rain: boolean | null; forecastDay: string; enabled: boolean;
}) {
  const rules = useHouseRules();
  const active = enabled && rules.some((rule) => rule.enabled);
  const { snap, mode } = useLive();
  const discreet = useDiscreet();
  const [now, setNow] = useState(() => Date.now());
  const seen = useRef(new Set<string>());
  useEffect(() => {
    if (!active || discreet) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [active, discreet]);

  const observations = useMemo(() => active && !discreet && mode !== "offline" && mode !== "connecting" ? rules.filter(({ enabled }) => enabled).map((rule) => ({
    rule,
    result: matchRule(rule, snap, Number(hourAt.format(now)), localDay.format(now) === forecastDay ? rain : null),
  })) : [], [active, rules, discreet, mode, snap, now, forecastDay, rain]);
  useEffect(() => {
    for (const { rule, result } of observations) {
      if (rule.action === "attention" || result === null) continue;
      const key = `journal.house-rule-latch.${rule.id}.${rule.condition}.${rule.action}`;
      if (!result) {
        seen.current.delete(key);
        try { if (localStorage.getItem(key)) localStorage.removeItem(key); } catch { /* Browser storage is optional. */ }
        continue;
      }
      if (seen.current.has(key)) continue;
      if (rule.action === "desktop" && (typeof Notification === "undefined" || Notification.permission !== "granted")) continue;
      seen.current.add(key);
      try {
        if (localStorage.getItem(key)) continue;
        localStorage.setItem(key, "1");
      } catch { /* Retain this tab's latch when storage is unavailable. */ }
      if (rule.action === "sound") tone(rule.condition === "charge-finished" ? "done" : "alert");
      else {
        try { new Notification("Model 3 Journal", { body: RULE_CONDITIONS[rule.condition], tag: key }); }
        catch { /* Some devices expose the API without supporting desktop notifications. */ }
      }
    }
  }, [observations]);

  const notices = useMemo(() => {
    const matches = observations.flatMap(({ rule, result }) => rule.action === "attention" && result ? [rule] : []);
    return matches.length ? matches : NO_NOTICES;
  }, [observations]);
  return <RuleAttention value={notices}>{children}</RuleAttention>;
}
