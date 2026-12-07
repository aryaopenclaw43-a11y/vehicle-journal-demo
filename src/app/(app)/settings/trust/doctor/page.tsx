import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";

import { Card } from "@/components/kit";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { type Section, runDoctor } from "@/server/data-doctor";

import { NameForm, UndoFix } from "./forms";

export const metadata: Metadata = { title: "Data doctor" };
export const dynamic = "force-dynamic";

function Empty({ section, none }: { section: Section<unknown>; none: string }) {
  if (!section.ok) return <p className="t-subhead text-text-2">This check could not run just now.</p>;
  if (!section.items.length) return <p className="t-subhead text-text-2">{none}</p>;
  return null;
}
const more = (section: Section<unknown>) => (section.ok && section.total > section.items.length ? <p className="t-footnote mt-2 text-text-2">Showing {section.items.length} of {section.total}.</p> : null);

export default async function DoctorPage() {
  if ((await cookies()).get("demo")?.value === "1") {
    return <div className="grid gap-4"><h1 className="t-large-title">Data doctor</h1><Card>Data doctor is hidden in Demo.</Card></div>;
  }
  const { nameless, charges, places, jumps, fixes } = await runDoctor();
  return (
    <div className="grid gap-4">
      <Link href="/settings/trust" className="press t-body inline-flex min-h-11 items-center text-champagne">Trust and audit</Link>
      <h1 className="t-large-title">Data doctor</h1>
      <p className="t-subhead text-text-2">Finds odd records in TeslaMate's data. It never changes TeslaMate. A fix is stored in the Journal, only after you confirm it, and every fix can be undone. Only drives with no place name have a fix so far; the other findings say why they need a look.</p>
      <DiscreetPanel>
        <Card title="Drives with no place name" subtitle="Start or end that TeslaMate could not name">
          <Empty section={nameless} none="Every drive has a place name." />
          {nameless.ok && nameless.items.length > 0 && (
            <ul className="grid gap-4" data-private>
              {nameless.items.map((drive) => <li key={drive.id} className="border-b border-separator pb-4 last:border-b-0 last:pb-0"><NameForm drive={drive} /></li>)}
            </ul>
          )}
          {more(nameless)}
        </Card>

        <Card title="Fixes you made" subtitle="Names the Journal shows instead of nothing">
          <Empty section={fixes} none="You have not made any fixes yet." />
          {fixes.ok && fixes.items.length > 0 && (
            <ul className="grid gap-3" data-private>
              {fixes.items.map((fix) => (
                <li key={fix.driveId} className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0"><p className="t-body">{fix.when}</p><p className="t-footnote text-text-2">{[fix.start && `Start: ${fix.start}`, fix.end && `End: ${fix.end}`].filter(Boolean).join(" · ")}</p></div>
                  <UndoFix driveId={fix.driveId} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Charging sessions with energy that cannot be right" subtitle="Same limits as the nightly audit. No fix yet: correct the session in TeslaMate.">
          <Empty section={charges} none="No session has energy that cannot be right." />
          {charges.ok && charges.items.length > 0 && (
            <ul className="grid gap-2" data-private>
              {charges.items.map((c) => <li key={c.id} className="t-subhead"><span className="font-semibold">{c.when}</span> · {c.kwh == null ? "no energy" : `${c.kwh.toFixed(1)} kWh`} <span className="text-text-2">{c.problem}</span></li>)}
            </ul>
          )}
          {more(charges)}
        </Card>

        <Card title="Places a few metres apart" subtitle="Saved as separate places within 30 metres. No fix yet: the pages that use places do not read merges.">
          <Empty section={places} none="No two saved places are that close together." />
          {places.ok && places.items.length > 0 && (
            <ul className="grid gap-2" data-private>
              {places.items.map((p, i) => <li key={`${p.a}:${p.b}:${i}`} className="t-subhead">{p.a} and {p.b} <span className="text-text-2">· {p.metres.toFixed(0)} m apart</span></li>)}
            </ul>
          )}
          {more(places)}
        </Card>

        <Card title="GPS jumps" subtitle="A position far and fast from the one before it, in the last 120 days. No fix yet: maps and trails do not read overrides.">
          <Empty section={jumps} none="No GPS jumps found." />
          {jumps.ok && jumps.items.length > 0 && (
            <ul className="grid gap-2" data-private>
              {jumps.items.map((j, i) => <li key={`${j.drive}:${i}`} className="t-subhead"><Link href={`/drives/${j.drive}`} className="text-champagne underline">{j.when}</Link> · {j.metres.toFixed(0)} m in one step <span className="text-text-2">({j.kmh.toFixed(0)} km/h)</span></li>)}
            </ul>
          )}
          {more(jumps)}
        </Card>
      </DiscreetPanel>
    </div>
  );
}
