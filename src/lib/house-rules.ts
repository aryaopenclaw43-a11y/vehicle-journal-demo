import type { LiveSnapshot } from "../server/live-types";

export const RULE_LIMIT = 20;
export const RULE_CONDITIONS = {
  "rain-window": "Rain forecast with a window open",
  "charge-finished": "Charging finished",
  "low-night": "Battery low and unplugged at night",
  "unlocked-night": "Car unlocked at night",
} as const;

export type Condition = keyof typeof RULE_CONDITIONS;
export type RuleAction = "attention" | "desktop" | "sound";
export type HouseRule = {
  id: string;
  condition: Condition;
  action: RuleAction;
  enabled: boolean;
  threshold: number;
  startHour: number;
};

export function newRule(id: string, condition: Condition = "low-night"): HouseRule {
  return { id, condition, action: "attention", enabled: false, threshold: 30, startHour: 21 };
}

export const STARTER_RULES = (Object.keys(RULE_CONDITIONS) as Condition[]).map((condition) => newRule(condition, condition));

export function parseRules(raw: string): HouseRule[] {
  try {
    const rows: unknown = JSON.parse(raw);
    if (!Array.isArray(rows)) return STARTER_RULES;
    const ids = new Set<string>();
    return rows.filter((rule): rule is HouseRule => {
      if (!rule || typeof rule.id !== "string" || !rule.id || ids.has(rule.id) ||
        !Object.hasOwn(RULE_CONDITIONS, rule.condition) || !["attention", "desktop", "sound"].includes(rule.action) ||
        typeof rule.enabled !== "boolean" || !Number.isInteger(rule.threshold) || rule.threshold < 1 || rule.threshold > 100 ||
        !Number.isInteger(rule.startHour) || rule.startHour < 0 || rule.startHour > 23) return false;
      ids.add(rule.id);
      return true;
    }).slice(0, RULE_LIMIT);
  } catch {
    return STARTER_RULES;
  }
}

/** null means the required observation is unavailable. It cannot trigger or rearm a rule. */
export function matchRule(rule: HouseRule, snap: LiveSnapshot | null, hour: number, rain: boolean | null): boolean | null {
  if (!rule.enabled) return false;
  if (!snap?.connected) return null;
  const v = snap.values;
  if (rule.condition === "rain-window") {
    if (rain === false || v.windows_open?.value === "false") return false;
    return rain && v.windows_open?.value === "true" ? true : null;
  }
  if (rule.condition === "charge-finished") {
    const charge = v.charging_state?.value;
    if (charge === "Complete") return true;
    return charge && ["Charging", "Starting", "Disconnected", "Stopped", "NoPower"].includes(charge) ? false : null;
  }
  const overnight = rule.startHour >= 6 ? hour >= rule.startHour || hour < 6 : hour >= rule.startHour && hour < 6;
  if (!overnight) return false;
  if (rule.condition === "unlocked-night") {
    const lock = v.locked?.value;
    return lock === "false" ? true : lock === "true" ? false : null;
  }
  const plugged = v.plugged_in?.value;
  const reading = v.battery_level?.value;
  const battery = reading?.trim() ? Number(reading) : NaN;
  if (plugged === "true" || (Number.isFinite(battery) && battery >= rule.threshold)) return false;
  return plugged === "false" && Number.isFinite(battery) && battery >= 0 ? true : null;
}
