import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { PageHeader } from "@/components/page-header";
import { validDay } from "@/lib/timeline";
import { getAllDrives, localDay } from "@/server/drive-data";
import { getCharges, today } from "@/server/journal-data";
import { visitedPlaces } from "@/server/streets";
import { getStory } from "@/server/story";
import { dayId, getNote } from "@/server/vault/files";

import { Postcard } from "./postcard";

export const metadata: Metadata = { title: "Postcard of the day" };

export default async function PostcardPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const [query, jar] = await Promise.all([searchParams, cookies()]);
  const header = <PageHeader title="Postcard of the day" actions={<Link href="/print" className="inline-flex min-h-11 items-center text-champagne underline">Print Shop</Link>} />;
  if (jar.get("demo")?.value === "1") return <div className="grid gap-4">{header}<p>Postcards are hidden in Demo.</p></div>;
  const [drives, charges] = await Promise.all([getAllDrives(), getCharges()]);
  const days = [...new Set([...drives.map((drive) => localDay(drive.start)), ...charges.map((charge) => charge.day)])].sort().reverse();
  const day = query.day === undefined ? days[0] : query.day;
  const dayExists = day && validDay(day) && day <= today() && days.includes(day);
  const picker = days.length > 0 && <form action="/print/postcard" className="flex flex-wrap items-end gap-2">
    <label className="grid gap-1 text-sm">Recorded day
      <select name="day" defaultValue={dayExists ? day : days[0]} className="min-h-11 rounded-lg border bg-surface-2 px-3">
        {days.map((date) => <option key={date}>{date}</option>)}
      </select>
    </label>
    <button className="min-h-11 rounded-lg border px-3" type="submit">Show postcard</button>
  </form>;
  if (!dayExists) return <div className="grid gap-4">{header}<DiscreetPanel>{picker}<p>No completed drive or charge is recorded for this day.</p></DiscreetPanel></div>;

  const [story, places, note] = await Promise.all([getStory(day), visitedPlaces().catch(() => []), getNote(dayId(day)).catch(() => null)]);
  const temperatures = drives.flatMap((drive) => localDay(drive.start) === day && drive.temp !== null ? [drive.temp] : []);
  const temperature = temperatures.length
    ? `${Math.round(temperatures.reduce((sum, temp) => sum + temp, 0) / temperatures.length)} °C average while driving`
    : "Temperature unavailable";
  const stamp = places.find((place) => place.first === day)?.name.split(",")[0] ?? "Model 3 Journal";
  const diary = story.diary?.map((line) => line.map((bit) => typeof bit === "string" ? bit : "[amount hidden]").join("")) ?? [];

  return <div className="mx-auto grid w-full max-w-4xl gap-4">{header}<DiscreetPanel>
    {picker}
    <Postcard day={day} temperature={temperature} stamp={stamp} diary={diary} target={note ? dayId(day) : "Home"} />
  </DiscreetPanel></div>;
}
