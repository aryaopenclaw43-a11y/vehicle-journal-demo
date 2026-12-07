import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { Award } from "lucide-react";

import { InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { List, Row } from "@/components/kit/list";
import { EmptyState } from "@/components/kit/states";
import { PageHeader } from "@/components/page-header";
import { getRecords } from "@/server/drive-data";
import { read } from "@/server/db";

import { RecordMap } from "./record-map";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Records" };

export default async function RecordsPage() {
  const [records, jar] = await Promise.all([getRecords(), cookies()]);
  const ids = [...new Set(records.flatMap((record) => record.id == null ? [] : [record.id]))];
  const coordinates = ids.length ? await read<{ id: number; lon: number; lat: number }>(
    `select d.id, p.longitude::float as lon, p.latitude::float as lat
       from drives d join positions p on p.id = d.end_position_id
      where d.id = any($1::int[]) and p.latitude is not null and p.longitude is not null`, [ids],
  ).catch(() => []) : [];
  const at = new Map(coordinates.map((row) => [row.id, row]));
  const spots = records.flatMap(({ id, label, value }) => {
    const point = id == null ? undefined : at.get(id);
    return point ? [{ ...point, label, value }] : [];
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Records"
        actions={<Link href="/drives/records/cards" className="inline-flex min-h-11 items-center rounded-lg border px-3 text-champagne">Collector cards</Link>}
        info={
          <InfoButton title="Records">
            <p>Your longest drive, best and worst efficiency, coldest drive, and busiest days since TeslaMate started. Efficiency counts drives of 3 km or more. Each record opens its drive.</p>
          </InfoButton>
        }
      />
      {spots.length > 0 && <Card title="Record flags" subtitle="Flags mark the last saved position of each record drive. Whole-day records stay in the list.">
        <RecordMap records={spots} theme={jar.get("theme")?.value === "light" ? "light" : "dark"} />
      </Card>}
      {records.length ? (
        <List>
          {records.map((r) => (
            <Row key={r.label} icon={Award} tone="accent" label={r.label} sub={r.sub} value={<span className="t-headline text-foreground">{r.value}</span>} href={r.id ? `/drives/${r.id}` : undefined} />
          ))}
        </List>
      ) : (
        <Card>
          <EmptyState>No drives yet. Records appear after the first drive.</EmptyState>
        </Card>
      )}
    </div>
  );
}
