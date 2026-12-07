import Link from "next/link";
import { cookies } from "next/headers";

import { backIssues } from "@/lib/front-archive";
import { getAllDrives, localDay } from "@/server/drive-data";
import { getCharges, today } from "@/server/journal-data";
import { listEditions, readEdition } from "@/server/front-editions";
import { Edition } from "./edition";

const date = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-CA", { dateStyle: "long", timeZone: "UTC" });

export default async function ArchivePage({ searchParams }: { searchParams: Promise<{ day?: string; edition?: string }> }) {
  const [{ day, edition }, drives, charges, originals, jar] = await Promise.all([
    searchParams, getAllDrives().catch(() => null), getCharges().catch(() => null), listEditions().catch(() => []), cookies(),
  ]);
  const requestsSaved = edition !== undefined;
  const selected = requestsSaved ? originals.find((issue) => issue.day === day && issue.edition === edition) : day ? undefined : originals[0];
  const original = selected ? await readEdition(selected.day, selected.edition, jar.get("demo")?.value === "1").catch(() => null) : null;
  const issues = drives && charges ? backIssues([
    ...drives.map((d) => ({ day: localDay(d.start), km: d.km })),
    ...charges.map((c) => ({ day: localDay(c.start), kwh: c.used })),
  ], today()) : null;
  const current = requestsSaved ? undefined : day ? issues?.find((issue) => issue.day === day) : issues?.[0];
  return (
    <article className="front-page-print mx-auto grid max-w-4xl gap-5 rounded-2xl border bg-surface-1 p-5 sm:p-9">
      <header className="border-b-2 pb-4 print:hidden">
        <Link href="/?view=frontpage" className="inline-flex min-h-11 items-center text-sm text-champagne">Today’s Front Page</Link>
        <h1 className="t-serif text-4xl">Back issues</h1>
        <p className="mt-2 text-text-2">Saved editions preserve the headline and stories from publication. Earlier records also have reconstructed summaries.</p>
      </header>
      {original ? <Edition issue={original} /> : current ? (
        <section aria-label="Selected issue" className="grid gap-2 border-b pb-5">
          <p className="text-sm text-text-2">{date(current.day)}</p>
          <h2 className="t-serif text-3xl">{current.drives ? "A day on the road" : "A day to recharge"}</h2>
          <ul className="grid gap-1 text-text-2">
            <li>{current.drives} {current.drives === 1 ? "drive" : "drives"} · {current.km.toLocaleString("en-CA", { maximumFractionDigits: 1 })} km</li>
            <li>{current.charges} {current.charges === 1 ? "charge" : "charges"} · {current.kwh.toLocaleString("en-CA", { maximumFractionDigits: 1 })} kWh from the charger</li>
          </ul>
          <Link className="inline-flex min-h-11 items-center text-champagne" href={`/?day=${current.day}`}>Open this day in the Time Machine</Link>
        </section>
      ) : <p>{requestsSaved ? "That saved edition is unavailable." : !issues ? "The archive is unavailable right now." : day ? "That issue is not in this archive." : "There are no earlier recorded days yet."}</p>}
      {originals.length ? <nav aria-label="Saved editions" className="grid gap-2 print:hidden"><h2 className="t-headline">Saved editions</h2><ul className="grid gap-2 sm:grid-cols-2">
        {originals.map((issue) => <li key={`${issue.day}-${issue.edition}`}><Link href={`/front-page/archive?day=${issue.day}&edition=${issue.edition}`} aria-current={original?.day === issue.day && original.edition === issue.edition ? "page" : undefined} className="flex min-h-11 items-center rounded-lg border px-3 aria-current:border-champagne">{date(issue.day)} · {issue.edition}</Link></li>)}
      </ul></nav> : null}
      {issues?.length ? <nav aria-label="Reconstructed issues" className="grid gap-2 print:hidden"><h2 className="t-headline">Reconstructed summaries</h2><ul className="grid gap-2 sm:grid-cols-2">
        {issues.map((issue) => <li key={issue.day}><Link href={`/front-page/archive?day=${issue.day}`} aria-current={!original && current?.day === issue.day ? "page" : undefined} className="flex min-h-11 items-center rounded-lg border px-3 aria-current:border-champagne">{date(issue.day)}</Link></li>)}
      </ul></nav> : null}
    </article>
  );
}
