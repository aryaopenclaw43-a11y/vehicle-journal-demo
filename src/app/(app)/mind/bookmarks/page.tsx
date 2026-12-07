import { cookies } from "next/headers";
import { PageHeader } from "@/components/page-header";
import { validDay } from "@/lib/timeline";
import { read } from "@/server/db";
import { today } from "@/server/journal-data";
import { Bookmarks } from "./bookmarks";

const clock = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":");

export default async function BookmarkPage({ searchParams }: { searchParams: Promise<{ day?: string; t?: string }> }) {
  const [params, jar] = await Promise.all([searchParams, cookies()]);
  const now = today();
  const day = params.day && validDay(params.day) && params.day <= now ? params.day : now;
  const seconds = Number(params.t);
  const time = Number.isInteger(seconds) && seconds >= 0 && seconds < 86400 ? clock(seconds) : "12:00:00";
  const demo = jar.get("demo")?.value === "1";
  const marks = demo ? [] : await read<{ id: number; day: string; seconds: number; note: string }>(
    "select id, day::text, seconds, note from journal.bookmarks where deleted_at is null order by day desc, seconds desc, id desc",
  ).catch(() => null);
  return <div className="grid gap-4">
    <PageHeader title="Time bookmarks" sub="Leave a note at a moment and jump back to it in the Time Machine." />
    {demo ? <p>Bookmarks are hidden in Demo.</p> : <Bookmarks marks={marks?.map((m) => ({ ...m, when: `${m.day} · ${clock(m.seconds)}` })) ?? []} day={day} time={time} today={now} unavailable={!marks} />}
  </div>;
}
