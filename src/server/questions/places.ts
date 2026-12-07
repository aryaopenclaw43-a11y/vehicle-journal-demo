import "server-only";

import { getAllDrives, getPlacesVisited, getRecords, localDay } from "../drive-data";
import type { DriveItem } from "../drives";
import { answer, empty, median, total, when } from "./answers";
import { drivesHref, inDays, km1, notRecorded, num } from "./ctx";
import type { Blank, Question, Range } from "./types";

const href = "/drives/places";
const places = (
  id: string,
  text: string,
  keywords: string,
  run: Question["answer"],
  blank?: Blank,
  withPeriod = false,
): Question => ({ id: "place-" + id, category: "places", text, keywords, blank, withPeriod, answer: run });
const toPlace = (d: DriveItem) => d.to?.split(",")[0] || null;
const rowsIn = async (range: Range) => (await getAllDrives()).filter((d) => inDays(localDay(d.start), range));

async function record(label: string) {
  const r = (await getRecords()).find((r) => r.label === label);
  return r
    ? answer(r.value, r.id == null ? "/drives/records" : `/drives/${r.id}`, [{ label, value: r.value }], [r.sub])
    : notRecorded("There are no eligible drives in the records.", "/drives/records");
}

function driveAnswer(drive: DriveItem | undefined, first: boolean) {
  if (!drive) return empty("No completed drives are saved.", "/drives");
  return answer(
    when(drive.start),
    `/drives/${drive.id}`,
    [
      {
        label: first ? "Earliest completed recorded drive" : "Most recent completed recorded drive",
        value: when(drive.start),
      },
      { label: "Distance", value: km1(drive.km) },
      { label: "Duration", value: `${num(drive.minutes)} min` },
    ],
    [
      `${drive.from ?? "Unknown origin"} → ${drive.to ?? "Unknown destination"}`,
      first ? "Covers drives from when TeslaMate started recording." : "Counts completed drives of at least 0.2 km.",
    ],
  );
}

export const PLACES = [
  places(
    "visits",
    "How many times did I visit {place}?",
    "visits count arrivals destination",
    async ({ place }) => {
      if (!place) return notRecorded("Choose a saved destination to count arrivals.", href);
      const row = (await getPlacesVisited()).find((r) => r.place === place);
      const n = row?.visits ?? 0;
      return answer(`${num(n)} recorded visits to ${place}`, href, [
        { op: "=", label: "Completed drives ending at this place", value: num(n) },
      ]);
    },
    "place",
  ),
  places(
    "km",
    "How many km did I drive to {place} {period}?",
    "destination distance travel",
    async ({ place, range }) => {
      if (!place) return notRecorded("Choose a saved destination.", href);
      const rows = (await rowsIn(range)).filter((d) => toPlace(d) === place);
      const distance = km1(total(rows, (d) => d.km));
      return answer(`${distance} to ${place} ${range.phrase}`, drivesHref(range), [
        { label: "Recorded arrivals at this place", value: num(rows.length) },
        { op: "=", label: "Sum of drive distances", value: distance },
      ]);
    },
    "place",
    true,
  ),
  places("popular", "Which places do I visit most?", "popular destinations frequent visits ranking", async () => {
    const rows = (await getPlacesVisited()).filter((r) => r.place !== "Unknown place").slice(0, 4);
    if (!rows.length) return notRecorded("No drives have a named destination yet.", href);
    return answer(
      `${rows[0].place} is the most visited recorded place`,
      href,
      rows.map((r) => ({ label: r.place, value: `${num(r.visits)} visits` })),
      rows.map((r) => `${r.place} · ${num(r.visits)} visits`),
    );
  }),
  places(
    "distinct",
    "How many different places did I visit {period}?",
    "unique distinct destinations count",
    async ({ range }) => {
      const rows = await rowsIn(range);
      const names = new Set(
        rows.flatMap((d) => {
          const p = toPlace(d);
          return p ? [p] : [];
        }),
      );
      return answer(
        `${num(names.size)} different recorded destinations ${range.phrase}`,
        href,
        [
          { label: "Completed drives in the period", value: num(rows.length) },
          { op: "=", label: "Distinct named destinations", value: num(names.size) },
        ],
        ["The same destination label counts once."],
      );
    },
    "period",
  ),
  places("longest", "What is my longest trip ever?", "farthest drive longest record", () => record("Longest drive")),
  places("best-efficiency", "What is my most efficient drive ever?", "record lowest energy wh/km", () =>
    record("Best efficiency"),
  ),
  places("worst-efficiency", "What is my least efficient drive ever?", "record highest energy wh/km", () =>
    record("Worst efficiency"),
  ),
  places(
    "fastest",
    "What is my fastest average speed on one drive?",
    "speed fastest average distance duration",
    async () => {
      const ranked = (await getAllDrives())
        .filter((d) => d.minutes > 0)
        .map((d) => ({ d, speed: (d.km * 60) / d.minutes }))
        .sort((a, b) => b.speed - a.speed);
      const best = ranked[0];
      if (!best) return notRecorded("No completed drives have usable durations.", "/drives/records");
      const { d, speed } = best;
      return answer(
        `${num(speed, 1)} km/h was the fastest drive average`,
        `/drives/${d.id}`,
        [
          { label: "Distance", value: km1(d.km) },
          { op: "÷", label: "Drive time", value: `${num(d.minutes)} min` },
          { op: "=", label: "Average speed", value: `${num(speed, 1)} km/h` },
        ],
        [when(d.start)],
      );
    },
  ),
  places("largest-day", "Which day did I drive the most km ever?", "highest daily distance record", () =>
    record("Most km in a day"),
  ),
  places("last", "What was my last drive?", "recent latest trip", async () =>
    driveAnswer((await getAllDrives())[0], false),
  ),
  places("first", "What was my first drive in this car?", "earliest recorded trip", async () =>
    driveAnswer((await getAllDrives()).at(-1), true),
  ),
  places(
    "tag",
    "How many drives were {tag} {period}?",
    "uber family personal untagged labeled count",
    async ({ tag, range }) => {
      const rows = await rowsIn(range);
      const match = rows.filter((d) => (tag === "none" ? d.tag == null : d.tag === tag));
      const label = { uber: "Uber", family: "family", personal: "personal", none: "untagged" }[tag];
      return answer(
        `${num(match.length)} ${label} drives ${range.phrase}`,
        drivesHref(range),
        [
          { label: "Completed drives in the period", value: num(rows.length) },
          { op: "=", label: `Drives with the ${label} selection`, value: num(match.length) },
        ],
        ["Uses saved tags."],
      );
    },
    "tag",
    true,
  ),
  places(
    "home-duration",
    "How long does the drive from home to {place} usually take?",
    "duration commute home minutes typical",
    async ({ place }) => {
      if (!place) return notRecorded("Choose a saved destination.", href);
      const rows = (await getAllDrives()).filter(
        (d) => d.from?.split(",")[0].toLowerCase() === "home" && toPlace(d) === place && d.minutes > 0,
      );
      const typical = median(rows.map((d) => d.minutes));
      if (typical == null) return notRecorded(`No timed drives are saved from Home to ${place}.`, href);
      return answer(`Usually ${num(typical, 1)} min from Home to ${place}`, href, [
        { label: "Recorded drives from Home to this destination", value: num(rows.length) },
        { op: "=", label: "Median driving time", value: `${num(typical, 1)} min` },
      ]);
    },
    "place",
  ),
  places(
    "outside",
    "How far have I driven outside Demo region {period}?",
    "city limits outside Demo region route kilometres",
    async () =>
      notRecorded(
        "TeslaMate stores GPS points. The Journal has no city-boundary data to split the distance at Demo region’s city limits.",
        "/drives/map",
      ),
    "period",
  ),
];
