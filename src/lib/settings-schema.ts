// Every editable setting, grouped as on the Settings page. Used for both the form and the server check.

export type Field =
  | { key: string; label: string; kind: "number"; unit?: string; min: number; max: number; step?: string; optional?: boolean; help?: string }
  | { key: string; label: string; kind: "date"; help?: string }
  | { key: string; label: string; kind: "choice"; options: { value: string; label: string }[]; help?: string }
  | { key: string; label: string; kind: "text"; max: number; help?: string }
  | { key: string; label: string; kind: "bool"; help?: string }
  /** Stored as ["HH:MM","HH:MM"]. */
  | { key: string; label: string; kind: "timeRange"; help?: string };

export type Group = { id: string; title: string; intro?: string; fields: Field[] };

/** Checks one raw form value against its field. Shared by the Settings page and every inline edit button. */
export function parseField(f: Field, raw: string): { ok: true; value: unknown } | { ok: false; message: string } {
  const s = raw.trim();
  switch (f.kind) {
    case "number": {
      if (s === "") return f.optional ? { ok: true, value: null } : { ok: false, message: `${f.label} can't be empty.` };
      const n = Number(s.replace(/[$,%\s]/g, ""));
      if (!Number.isFinite(n) || n < f.min || n > f.max) {
        return { ok: false, message: `${f.label} must be between ${f.min.toLocaleString("en-CA")} and ${f.max.toLocaleString("en-CA")}.` };
      }
      return { ok: true, value: n };
    }
    case "date":
      return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
        ? { ok: true, value: s }
        : { ok: false, message: `Pick a date for ${f.label.toLowerCase()}.` };
    case "bool":
      return s === "true" || s === "false" ? { ok: true, value: s === "true" } : { ok: false, message: "Choose on or off." };
    case "choice":
      if (!f.options.some((o) => o.value === s)) return { ok: false, message: `Pick an option for ${f.label.toLowerCase()}.` };
      return { ok: true, value: /^\d+$/.test(s) ? Number(s) : s };
    case "text":
      if (!s) return { ok: false, message: `${f.label} can't be empty.` };
      return s.length > f.max ? { ok: false, message: `${f.label} is too long.` } : { ok: true, value: s };
    case "timeRange": {
      const m = s.match(/^(\d{1,2}:\d{2})\s*(?:-|to|–)\s*(\d{1,2}:\d{2})$/);
      if (!m) return { ok: false, message: `Write ${f.label.toLowerCase()} like 06:30-10:00.` };
      const pad = (t: string) => t.padStart(5, "0");
      const [a, b] = [pad(m[1]), pad(m[2])];
      if (a >= b || a > "23:59" || b > "23:59") return { ok: false, message: "The start must be before the end." };
      return { ok: true, value: [a, b] };
    }
  }
}

/** How a stored value shows in an input box. */
export function fieldInputValue(f: Field, v: unknown): string {
  if (v == null) return "";
  if (f.kind === "timeRange" && Array.isArray(v)) return `${v[0]}-${v[1]}`;
  return String(v);
}

export const SETTING_GROUPS: Group[] = [
  {
    id: "goal",
    title: "Car, loan and goal",
    intro:
      "The goal is the car's full cost: the price with tax and freight plus all the loan interest. Uber earnings and gas savings pay it back. Loan payments are counted by themselves on the payment day each month.",
    fields: [
      { key: "car_price_before_tax", label: "Car price before tax", kind: "number", unit: "$", min: 0, max: 500_000, optional: true, help: "For your records only." },
      { key: "car_price_total", label: "Price with tax and freight", kind: "number", unit: "$", min: 1_000, max: 500_000 },
      { key: "down_payment", label: "Down payment", kind: "number", unit: "$", min: 0, max: 500_000 },
      { key: "loan_rate_pct", label: "Loan interest", kind: "number", unit: "% a year", min: 0, max: 30, step: "0.01" },
      { key: "loan_payment_month", label: "Loan payment", kind: "number", unit: "$ a month", min: 1, max: 10_000 },
      { key: "loan_first_payment", label: "First payment", kind: "date", help: "Later payments come out on the same day each month." },
      { key: "goal_start_date", label: "Bought on", kind: "date" },
      { key: "split_payoff_pct", label: "Share that goes to the goal", kind: "number", unit: "%", min: 0, max: 100, step: "1", help: "The rest goes to the jar." },
      { key: "insurance_month", label: "Insurance", kind: "number", unit: "$ a month", min: 0, max: 5_000 },
      { key: "insurance_first_payment", label: "First insurance payment", kind: "date", help: "Later payments come out on the same day each month." },
    ],
  },
  {
    id: "planner",
    title: "Payoff planner",
    intro: "Save part of your Uber money in a side account and pay the loan a lump sum each time it reaches a set amount.",
    fields: [
      { key: "plan_years", label: "Pay the car off in", kind: "number", unit: "years", min: 1, max: 8, step: "0.5" },
      { key: "plan_uber_month", label: "Uber earnings in a normal month", kind: "number", unit: "$", min: 0, max: 20_000, optional: true, help: "Leave empty to use your recent pace." },
      { key: "plan_save_pct", label: "Share of Uber put in the side account", kind: "number", unit: "%", min: 0, max: 100, step: "1" },
      { key: "plan_lump_sum", label: "Pay the loan when the side account reaches", kind: "number", unit: "$", min: 100, max: 100_000, step: "100" },
    ],
  },
  {
    id: "fsd",
    title: "FSD and resale",
    fields: [
      { key: "fsd_month_price", label: "FSD price", kind: "number", unit: "$ a month", min: 0, max: 1_000, optional: true },
      { key: "fsd_months_paid", label: "Months of FSD paid so far", kind: "number", unit: "months", min: 0, max: 240, optional: true, help: "Used by the FSD tracker on Money insights." },
      {
        key: "fsd_goal_months",
        label: "Months to save for",
        kind: "choice",
        options: [
          { value: "1", label: "1 month" },
          { value: "2", label: "2 months" },
        ],
      },
      { key: "resale_estimate", label: "Resale value after 8 years", kind: "number", unit: "$", min: 0, max: 200_000, optional: true, help: "Optional. Used for the real net cost." },
    ],
  },
  {
    id: "compare",
    title: "Gas car to compare with",
    fields: [
      {
        key: "compare_default",
        label: "Compare with",
        kind: "choice",
        options: [
          { value: "civic", label: "Civic Hybrid" },
          { value: "rav4", label: "RAV4 Hybrid" },
        ],
      },
      { key: "compare_civic_l100", label: "Civic Hybrid uses", kind: "number", unit: "L/100 km", min: 1, max: 30, step: "0.1" },
      { key: "compare_rav4_l100", label: "RAV4 Hybrid uses", kind: "number", unit: "L/100 km", min: 1, max: 30, step: "0.1" },
    ],
  },
  {
    id: "battery",
    title: "Battery and warranty",
    intro: "Check the warranty terms on Tesla Canada and put the real delivery date here.",
    fields: [
      { key: "battery_baseline_km", label: "Range at 100% when new", kind: "number", unit: "km", min: 200, max: 800, step: "0.1" },
      { key: "delivery_date", label: "Delivery date", kind: "date" },
      { key: "warranty_years", label: "Battery warranty", kind: "number", unit: "years", min: 1, max: 15, step: "1" },
      { key: "warranty_km", label: "Battery warranty", kind: "number", unit: "km", min: 10_000, max: 500_000, step: "1000" },
      { key: "warranty_pct", label: "Capacity covered down to", kind: "number", unit: "%", min: 50, max: 90, step: "1" },
      { key: "mild_best_wh_km", label: "Mild-weather best", kind: "number", unit: "Wh/km", min: 60, max: 300, step: "1" },
      { key: "hard_accel_kw", label: "Hard acceleration above", kind: "number", unit: "kW", min: 50, max: 400, step: "5" },
    ],
  },
  {
    id: "places",
    title: "Places",
    intro:
      "Home and school are found by distance from these points. Use \"Set to where the car is now\" when the car is parked there. Weather uses the Demo region point.",
    fields: [
      { key: "home_lat", label: "Home latitude", kind: "number", min: -90, max: 90, step: "0.000001" },
      { key: "home_lon", label: "Home longitude", kind: "number", min: -180, max: 180, step: "0.000001" },
      { key: "school_name", label: "School name", kind: "text", max: 60 },
      { key: "school_lat", label: "School latitude", kind: "number", min: -90, max: 90, step: "0.000001" },
      { key: "school_lon", label: "School longitude", kind: "number", min: -180, max: 180, step: "0.000001" },
      { key: "place_radius_m", label: "Counts as there within", kind: "number", unit: "m", min: 50, max: 2_000, step: "10" },
      { key: "weather_lat", label: "Weather latitude", kind: "number", min: -90, max: 90, step: "0.0001" },
      { key: "weather_lon", label: "Weather longitude", kind: "number", min: -180, max: 180, step: "0.0001" },
    ],
  },
  {
    id: "expected",
    title: "Expected entries",
    intro: "The Journal can tell when something you normally enter is still missing. Loan and insurance payments are counted by themselves on their dates, so they are never missing. Missing items show on the Ledger and as one line in Needs attention.",
    fields: [
      { key: "expected_grace_days", label: "Days to wait before it counts as missing", kind: "number", unit: "days", min: 0, max: 14, step: "1", help: "Default 3." },
      { key: "expected_uber", label: "Uber earnings for weeks with Uber-tagged drives", kind: "bool" },
      { key: "expected_home_gaps", label: "Home charging for days TeslaMate was not recording", kind: "bool", help: "Looks at recording gaps of six hours or more." },
      { key: "expected_home_monthly", label: "A home-energy entry in every completed month", kind: "bool", help: "Off by default, because TeslaMate records home charging itself." },
    ],
  },
  {
    id: "trips",
    title: "Uber and family trips",
    fields: [
      { key: "wear_cents_per_km", label: "Wear allowance per km", kind: "number", unit: "¢", min: 0, max: 50, step: "0.5", optional: true, help: "Used only by the true hourly wage on the Earnings page: tires, servicing and depreciation per km. Default 6 cents. It never changes any other figure." },
      { key: "break_reminder", label: "Break reminder on the shift screen", kind: "bool", help: "A soft line when you park after a long stretch of driving. No sound unless sounds are on." },
      { key: "break_minutes", label: "Remind after", kind: "number", unit: "min", min: 30, max: 360, step: "5", optional: true, help: "Continuous driving time, where the gaps between drives are under ten minutes. Default 120." },
      { key: "uber_weekly_goal", label: "Weekly Uber goal", kind: "number", unit: "$", min: 50, max: 20_000, optional: true, help: "Shown as a ring on the Earnings page." },
      { key: "school_auto_tag", label: "Tag school runs automatically", kind: "bool", help: "Weekday school runs are tagged Family by themselves. The two time windows only apply when this is on." },
      { key: "uber_start_date", label: "Uber started on", kind: "date", help: "Untagged drives before this day count as personal." },
      { key: "session_gap_minutes", label: "A session ends after parking for", kind: "number", unit: "minutes", min: 5, max: 600, step: "5" },
      { key: "school_morning", label: "Morning school run starts", kind: "timeRange", help: "Weekdays, home to school, e.g. 06:30-10:00." },
      { key: "school_afternoon", label: "Afternoon school run starts", kind: "timeRange", help: "Weekdays, school to home, e.g. 13:00-17:30." },
    ],
  },
  {
    id: "car",
    title: "Car and alerts",
    fields: [
      { key: "car_name", label: "Car name", kind: "text", max: 40, help: "Shown under the car drawing on Home." },
      {
        key: "map_tiles",
        label: "Map background",
        kind: "choice",
        options: [{ value: "none", label: "Fictional route grid" }],
        help: "The demo shows its fictional routes on a tile-free map.",
      },
      { key: "alert_tires", label: "Tire pressure alert", kind: "bool", help: "Shows or hides the low tire alert on Home." },
      { key: "alert_wash", label: "Wash reminder (November to April)", kind: "bool", help: "A reminder after 21 days of driving since the last logged wash, because of road salt." },
      { key: "alert_move", label: "Move package reminder", kind: "bool", help: "A gentle reminder every three months to make a move package, which is also the most complete backup." },
      { key: "alert_untagged", label: "Untagged sessions alert", kind: "bool", help: "Shows or hides the \"sessions need a tag\" alert and the dot on Drives." },
      { key: "tpms_low_bar", label: "Tire alert below", kind: "number", unit: "bar", min: 1.5, max: 3.5, step: "0.05", help: "2.6 bar is 38 psi. Recommended cold pressure is 2.9 bar (42 psi)." },
      { key: "wall_kwh_per_100km", label: "Energy use if not enough data", kind: "number", unit: "kWh/100 km", min: 5, max: 50, step: "0.1" },
      { key: "warming_kw", label: "Power used while warming", kind: "number", unit: "kW", min: 0.5, max: 12, step: "0.5", help: "Only for the rough warming estimate." },
    ],
  },
];

export const FIELDS = new Map(SETTING_GROUPS.flatMap((g) => g.fields.map((f) => [f.key, f] as const)));

export const PRICE_KINDS = [
  { kind: "gas", label: "Gas", unit: "$ a litre", max: 5 },
  { kind: "landlord", label: "Landlord electricity", unit: "$ a kWh", max: 5 },
  { kind: "fast", label: "Fast chargers (default)", unit: "$ a kWh", max: 5 },
  { kind: "hydro", label: "Sample utility (reference)", unit: "$ a kWh", max: 5 },
] as const;
