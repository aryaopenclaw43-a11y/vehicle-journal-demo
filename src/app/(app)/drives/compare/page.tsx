import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { List, Row } from "@/components/kit/list";
import { PageHeader } from "@/components/page-header";
import { getAllDrives, getDriveDetail } from "@/server/drive-data";
import { pickTiles } from "@/server/map-tiles";
import { getSettings, sStr, TZ } from "@/server/journal-data";

import { ComparePickers, MiniRoute } from "./_parts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Compare drives" };

const short = (p: string | null) => (p ? p.split(",")[0] : "Unknown place");
const when = (d: Date) => d.toLocaleDateString("en-CA", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ });

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string }> }) {
  const sp = await searchParams;
  const [all, settings, jar] = await Promise.all([getAllDrives(), getSettings(), cookies()]);
  const a = Number(sp.a) || null;
  const b = Number(sp.b) || null;
  const [da, db] = await Promise.all([a ? getDriveDetail(a) : null, b ? getDriveDetail(b) : null]);
  const tiles = pickTiles(settings);
  const theme = jar.get("theme")?.value === "light" ? "light" : "dark";
  const options = all.slice(0, 80).map((d) => ({ value: String(d.id), label: `${when(d.start)}: ${short(d.from)} → ${short(d.to)}` }));

  // "Same route, another day": the same two places and a similar distance.
  const same = da ? all.filter((d) => d.id !== da.drive.id && short(d.from) === short(da.drive.from) && short(d.to) === short(da.drive.to) && Math.abs(d.km - da.drive.km) <= da.drive.km * 0.1).slice(0, 6) : [];

  const rows = (x: typeof da) =>
    x
      ? [
          `${x.drive.km.toFixed(1)} km`,
          `${x.drive.minutes} min`,
          x.drive.whKm == null ? "–" : `${Math.round(x.drive.whKm)} Wh/km`,
          x.drive.temp == null ? "–" : `${Math.round(x.drive.temp)} °C`.replace("-", "−"),
          x.drive.speedMax == null ? "–" : `${Math.round(x.drive.speedMax)} km/h`,
          x.eff ? `${x.eff.score} of 100` : "–",
        ]
      : null;
  const labels = ["Distance", "Time", "Energy", "Outside", "Top speed", "Efficiency score"];
  const ra = rows(da);
  const rb = rows(db);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Compare drives"
        info={
          <InfoButton title="Compare two drives">
            <p>Pick two drives to see distance, time, energy, temperature and both routes side by side. If you start from one drive, drives on the same route on other days are suggested.</p>
          </InfoButton>
        }
      />
      <ComparePickers options={options} a={a ? String(a) : ""} b={b ? String(b) : ""} />

      {da && !db && same.length > 0 && (
        <List heading="Same route, another day">
          {same.map((d) => (
            <Row key={d.id} label={when(d.start)} sub={`${d.km.toFixed(1)} km · ${d.minutes} min`} href={`/drives/compare?a=${da.drive.id}&b=${d.id}`} />
          ))}
        </List>
      )}

      {ra && rb && da && db ? (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {[da, db].map((x, i) => (
              <Card key={x.drive.id} title={i === 0 ? "Drive A" : "Drive B"} subtitle={`${when(x.drive.start)} · ${short(x.drive.from)} → ${short(x.drive.to)}`} href={`/drives/${x.drive.id}`}>
                <MiniRoute series={x.series} tiles={tiles} theme={theme} />
              </Card>
            ))}
          </div>
          <Card title="Side by side">
            <table className="t-body w-full">
              <thead className="t-footnote text-text-2">
                <tr className="border-b border-separator">
                  <th className="py-2 text-left font-normal" />
                  <th className="py-2 text-right font-normal">Drive A</th>
                  <th className="py-2 text-right font-normal">Drive B</th>
                </tr>
              </thead>
              <tbody>
                {labels.map((l, i) => (
                  <tr key={l} className="border-b border-separator last:border-0">
                    <th className="py-2 text-left font-normal text-text-2">{l}</th>
                    <td className="py-2 text-right tabular-nums">{ra[i]}</td>
                    <td className="py-2 text-right tabular-nums">{rb[i]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      ) : (
        <p className="t-subhead text-text-2">
          Pick two drives above.{" "}
          <Link href="/drives" className="inline-flex min-h-11 items-center font-semibold text-champagne">
            Or start from the drives list
          </Link>
        </p>
      )}
    </div>
  );
}
