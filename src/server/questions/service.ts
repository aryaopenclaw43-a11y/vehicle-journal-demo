import "server-only";

import { getGlance } from "../car-glance";
import { getSoftwareHistory } from "../car-history";
import { read } from "../db";
import { getOdometer, getPlace, getService } from "../home";
import { getTireSeason } from "../health-extra";
import { getSettings, sNum, TZ } from "../journal-data";
import { carId, snapshot } from "../live";
import { answer, empty, when } from "./answers";
import { dayName, notRecorded, num } from "./ctx";
import type { Question } from "./types";

const href = "/car";
const service = (id: string, text: string, keywords: string, run: Question["answer"], period = false): Question => ({
  id: "car-" + id,
  category: "service",
  text,
  keywords,
  blank: period ? "period" : undefined,
  answer: run,
});
const WHEELS = [
  ["fl", "Front left"],
  ["fr", "Front right"],
  ["rl", "Rear left"],
  ["rr", "Rear right"],
] as const;
const psi = (bar: number) => `${num(bar * 14.5037738, 1)} psi`;

function tires() {
  const { values } = snapshot();
  return WHEELS.flatMap(([key, label]) => {
    const reading = values[`tpms_pressure_${key}`];
    const bar = Number(reading?.value);
    return Number.isFinite(bar) && bar > 0 && reading
      ? [{ label, bar, at: reading.at, warn: values[`tpms_soft_warning_${key}`]?.value === "true" }]
      : [];
  });
}

export const SERVICE = [
  service("next", "What service is due next?", "maintenance interval next reminder", async () => {
    const rows = await getService(await getOdometer());
    const next = rows.filter((r) => r.lastOn && r.dueText).sort((a, b) => b.used - a.used)[0];
    return next
      ? answer(
          next.label,
          "/car/service",
          [
            { label: "Last logged service", value: dayName(next.lastOn!) },
            { label: "Share of service interval used", value: `${num(next.used * 100)}%` },
            { op: "=", label: "Due by distance or time", value: next.dueText },
          ],
          ["Ranks scheduled services by how much of their interval has elapsed."],
        )
      : notRecorded("Log a completed service to start tracking its due date or distance.", "/car/service");
  }),
  service("rotation", "When did I last rotate the tires?", "tire tyre rotation previous log", async () => {
    const row = (await getService(null)).find((r) => r.key === "tires" || /rotat/i.test(r.label));
    if (!row?.lastOn) return notRecorded("There is no tire rotation in the service log.", "/car/service");
    return answer(dayName(row.lastOn), "/car/service", [
      { label: "Latest logged tire rotation", value: dayName(row.lastOn) },
      ...(row.lastKm == null ? [] : [{ label: "Logged odometer", value: `${num(row.lastKm, 1)} km` }]),
    ]);
  }),
  service("pressures", "What are the tire pressures now?", "tpms tyre wheel air psi bar", async () => {
    const rows = tires();
    if (!rows.length) return notRecorded("The live feed has not supplied tire pressures since it connected.", href);
    return answer(
      "Latest tire pressure readings",
      href,
      rows.map((r) => ({ label: r.label, value: psi(r.bar), note: `${num(r.bar, 2)} bar × 14.5038` })),
      [...rows.map((r) => `${r.label} ${psi(r.bar)}`)].slice(0, 4),
    );
  }),
  service("low-tire", "Is any tire low?", "tpms warning flat tyre pressure threshold", async () => {
    const rows = tires();
    if (!rows.length) return notRecorded("There are no tire readings to compare.", href);
    const threshold = sNum(await getSettings(), "tpms_low_bar", 2.6) ?? 2.6;
    const low = rows.filter((r) => r.bar < threshold || r.warn);
    return answer(
      low.length
        ? `Low pressure on ${low.map((r) => r.label.toLowerCase()).join(", ")}`
        : "No low pressure among the reported tires",
      href,
      [
        { label: "Journal warning threshold", value: psi(threshold) },
        ...rows.map((r) => ({
          label: r.label,
          value: psi(r.bar),
          note: r.warn ? "The car reported a warning" : undefined,
        })),
      ],
      [`${rows.length} of 4 tires reported.`],
    );
  }),
  service("odometer", "What is the odometer now?", "total distance odometer km", async () => {
    const odo = await getOdometer();
    return odo == null
      ? notRecorded("No odometer reading is saved.", href)
      : answer(`${num(odo, 1)} km on the odometer`, href, [
          { label: "Latest saved TeslaMate odometer", value: `${num(odo, 1)} km` },
        ]);
  }),
  service("version", "Which software version is the car on?", "firmware software version build", async () => {
    const [last] = (await getSoftwareHistory()).slice(-1);
    const live = snapshot();
    const current = live.connected ? live.values.version : undefined;
    const liveVersion = current?.value;
    const version = liveVersion === "" ? last?.version : liveVersion ?? last?.version;
    return !version
      ? notRecorded("No live version or software history is available.", "/car/software")
      : answer(version, "/car/software", [
          { label: current?.value ? "Latest received version" : "Latest saved update version", value: version },
        ]);
  }),
  service("update", "When was the last software update?", "last installed firmware update date", async () => {
    const last = (await getSoftwareHistory()).at(-1);
    return last
      ? answer(when(last.installed), "/car/software", [
          { label: "Latest saved update", value: last.version },
          { label: "Recorded start time", value: when(last.installed) },
        ])
      : notRecorded("No software update history is saved.", "/car/software");
  }),
  service("updates", "How many software updates has the car had?", "firmware installed updates count", async () => {
    const rows = await getSoftwareHistory();
    return answer(
      `${num(rows.length)} recorded software updates`,
      "/car/software",
      [{ op: "=", label: "Update history entries with a version", value: num(rows.length) }],
      ["Covers the history TeslaMate saved."],
    );
  }),
  service(
    "sleep",
    "How long has the car been asleep {period}?",
    "asleep hours state sleep",
    async ({ range }) => {
      const [r] = await read<{ tracked: number; hours: number }>(
        `with bounds as (select (($2::date::timestamp at time zone $4) at time zone 'utc') as lo,
         least(((($3::date + 1)::timestamp at time zone $4) at time zone 'utc'),now() at time zone 'utc') as hi)
       select count(*)::int as tracked, coalesce(sum(extract(epoch from
         least(coalesce(s.end_date,b.hi),b.hi)-greatest(s.start_date,b.lo)))
         filter (where s.state='asleep'),0)::float/3600 as hours
       from states s cross join bounds b where s.car_id=$1 and s.start_date<b.hi and coalesce(s.end_date,b.hi)>b.lo`,
        [carId, range.from, range.to, TZ],
      );
      return !r?.tracked
        ? notRecorded("TeslaMate has no state history for that period.", "/car/sleep")
        : answer(`${num(r.hours, 1)} h asleep ${range.phrase}`, "/car/sleep", [
            {
              op: "=",
              label: "Duration of saved asleep states within the selected period",
              value: `${num(r.hours, 1)} h`,
            },
          ]);
    },
    true,
  ),
  service("where", "Where is the car now?", "location live last known map", async () => {
    const live = snapshot();
    const lat = Number(live.values.latitude?.value);
    const lon = Number(live.values.longitude?.value);
    const current = live.connected && Number.isFinite(lat) && Number.isFinite(lon);
    const p = await getPlace(current ? { lat, lon } : undefined);
    if (p.lat == null || p.lon == null) return notRecorded("There is no saved or live position.", "/map");
    const location = p.name ?? p.address ?? "Position available on the map";
    const at = current ? live.values.latitude?.at : p.at;
    return answer(
      location,
      "/map",
      [
        {
          label: current ? "Latest position received from the car" : "Latest position saved by TeslaMate",
          value: at ? when(at) : location,
        },
      ],
      p.address && p.address !== location ? [p.address] : [],
    );
  }),
  service("parked", "How long has the car been parked?", "stationary last drive duration", async () => {
    const g = await getGlance();
    if (g.state === "driving") return empty("The car is currently driving.", href);
    const [d] = await read<{ end: Date | null; open: boolean }>(
      `select (select max(end_date) from drives where car_id=$1) as "end",
        exists(select 1 from drives where car_id=$1 and end_date is null and start_date > now() at time zone 'utc' - interval '12 hours') as open`,
      [carId],
    );
    if (!d?.end || d.open)
      return notRecorded("A recent completed drive and no ongoing drive are needed to estimate parked time.", href);
    const hours = Math.max(0, (Date.now() - d.end.getTime()) / 3600000);
    return answer(
      `About ${num(hours, 1)} h since the last recorded drive`,
      href,
      [
        { label: "Last drive ended", value: when(d.end) },
        { op: "=", label: "Time since that recorded stop", value: `${num(hours, 1)} h` },
      ],
      ["Unrecorded driving would change this estimate."],
    );
  }),
  service(
    "tire-season",
    "Is it time to change to winter or summer tires?",
    "season change tires seven degree",
    async () => {
      const t = await getTireSeason();
      if (t.now == null) return notRecorded("Seven days of saved weather are needed for this comparison.", href);
      return answer(
        t.now < 7 ? "Temperatures favour winter tires" : "Temperatures favour summer tires",
        href,
        [
          { label: "Latest seven-day average", value: `${num(t.now, 1)} °C` },
          { label: "Journal changeover threshold", value: "7 °C" },
          ...(t.cross ? [{ label: `Last crossing toward ${t.cross.to} tires`, value: dayName(t.cross.day) }] : []),
        ],
        ["The Journal uses temperature and does not track which tires are mounted."],
      );
    },
  ),
];
