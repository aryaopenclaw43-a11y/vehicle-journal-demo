import type { Metadata } from "next";
import { Settings2 } from "lucide-react";

import { Btn, InfoButton, List, Stat } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { EmptyState } from "@/components/kit/states";
import { PageHeader } from "@/components/page-header";
import { RouteSegments } from "@/components/route-segments";
import { km } from "@/lib/format";
import { getSettings, getUberKmByDay, sStr, today, TZ } from "@/server/journal-data";
import { countUntagged, ensureSessions, getSessions, type SessionRow, sessionTag } from "@/server/sessions";

import { DRIVES_SEGMENTS } from "../drives/_segments";
import { LogbookExport } from "./_components/logbook-export";
import { ShowFilter } from "./_components/show-filter";
import { TagButtons } from "./_components/tag-buttons";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Uber and family" };

const SHOW = [
  { value: "untagged", label: "Needs a tag" },
  { value: "week", label: "Last 7 days" },
  { value: "month", label: "Last 30 days" },
  { value: "all", label: "Everything" },
] as const;
type Show = (typeof SHOW)[number]["value"];

const range = (v: unknown) => (Array.isArray(v) ? `${v[0]} to ${v[1]}` : "not set");
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const localDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
const time = (d: Date) => d.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit", timeZone: TZ });
const dateLine = (d: Date) => d.toLocaleDateString("en-CA", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });

export default async function TripsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  let sessionsStale = false;
  try { await ensureSessions(); } catch { sessionsStale = true; }
  const sp = await searchParams;
  const settings = await getSettings();
  const uberStart = sStr(settings, "uber_start_date", "2030-01-01");
  const now = today();
  const [untagged, uberKm] = await Promise.all([countUntagged(uberStart), getUberKmByDay()]);
  const show: Show = SHOW.some((s) => s.value === sp.show) ? (sp.show as Show) : untagged > 0 ? "untagged" : "week";

  const fromDay = show === "week" ? addDays(now, -6) : show === "month" ? addDays(now, -29) : show === "untagged" ? uberStart : "2000-01-01";
  let sessions = await getSessions(fromDay);
  if (show === "untagged") sessions = sessions.filter((s) => s.tags.some((t) => t == null));

  const monthStart = `${now.slice(0, 7)}-01`;
  const uberWeek = uberKm.filter((u) => u.day >= addDays(now, -6)).reduce((s, u) => s + u.km, 0);
  const uberMonth = uberKm.filter((u) => u.day >= monthStart).reduce((s, u) => s + u.km, 0);

  // Group sessions by day for a calmer list.
  const byDay = new Map<string, SessionRow[]>();
  for (const s of sessions) byDay.set(localDay(s.start), [...(byDay.get(localDay(s.start)) ?? []), s]);

  const setting = (key: string, label: string, display: string) => ({ label, value: display, edit: { setting: key, value: settings[key] } });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Uber and family"
        info={
          <InfoButton
            title="Sessions"
            changeHref="/settings/trips"
            changeLabel="Trip rules"
            graphic={<p className="t-footnote text-text-2">Drives less than {String(settings.session_gap_minutes ?? 60)} minutes apart join one session.</p>}
            math={[
              setting("session_gap_minutes", "A session ends after parking for", `${settings.session_gap_minutes ?? 60} minutes`),
              setting("uber_start_date", "Uber started on", dateLine(new Date(`${uberStart}T12:00:00Z`))),
              setting("school_name", "School", String(settings.school_name ?? "School")),
              setting("school_morning", "Morning school run", range(settings.school_morning)),
              setting("school_afternoon", "Afternoon school run", range(settings.school_afternoon)),
            ]}
          >
            <p>Drives are grouped into sessions. Tap once to tag a whole session.</p>
            <p>Weekday school runs are tagged Family by themselves. Untagged drives before Uber started count as personal.</p>
          </InfoButton>
        }
        actions={
          <Btn asChild>
            <a href="/settings/trips">
              <Settings2 aria-hidden />
              Trip rules
            </a>
          </Btn>
        }
      />
      {sessionsStale && <p role="status">Showing saved sessions. New drives will appear when session grouping is available again.</p>}
      <RouteSegments label="Drives view" items={DRIVES_SEGMENTS} />

      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 [&>*]:min-w-[220px] [&>*]:flex-1 [&>*]:snap-start">
        <Stat
          label="Need a tag"
          value={String(untagged)}
          tone={untagged > 0 ? "warn" : undefined}
          note={`sessions since ${dateLine(new Date(`${uberStart}T12:00:00Z`))}`}
        />
        <Stat label="Uber, last 7 days" value={km(uberWeek)} unit="km" />
        <Stat label="Uber this month" value={km(uberMonth)} unit="km" href="/money" />
      </div>

      <ShowFilter options={SHOW.map((s) => ({ value: s.value, label: s.label }))} value={show} />

      {sessions.length === 0 ? (
        <Card>
          <EmptyState>{show === "untagged" ? "Every session is tagged. Nice." : "No sessions in this period."}</EmptyState>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          {[...byDay].map(([day, list]) => (
            <List key={day} heading={dateLine(new Date(`${day}T12:00:00Z`))}>
              {list.map((s) => {
                const t = sessionTag(s, uberStart);
                const untaggedRow = t.tag == null;
                const route = `${s.startPlace ?? "Unknown place"} → ${s.endPlace ?? "Unknown place"}`;
                return (
                  <div
                    key={s.id}
                    className="relative grid gap-2 px-4 py-3 after:absolute after:right-0 after:bottom-0 after:left-4 after:h-px after:bg-separator last:after:hidden md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-6"
                  >
                    <div className="min-w-0">
                      <p className="t-body flex items-center gap-2">
                        {untaggedRow && <span role="img" aria-label="Needs a tag" className="size-2 shrink-0 rounded-full bg-warn" />}
                        {time(s.start)} to {time(s.end)}
                        <span className="t-headline tabular-nums">{s.km.toFixed(1)} km</span>
                      </p>
                      <p className="t-subhead truncate text-text-2">
                        {route} · {s.driveIds.length} {s.driveIds.length === 1 ? "drive" : "drives"}
                      </p>
                    </div>
                    <TagButtons sessionId={s.id} current={t.tag} auto={t.auto} implied={t.implied} label={`${dateLine(s.start)} ${time(s.start)}`} />
                  </div>
                );
              })}
            </List>
          ))}
        </div>
      )}

      <Card
        title="CRA business-km logbook"
        subtitle="Every drive tagged Uber"
        info={
          <InfoButton title="CRA logbook">
            <p>Every drive tagged Uber, with date, times, start, end, km and purpose, plus your total km for the period.</p>
            <p>Rideshare drivers must register for GST. Confirm deductions with an accountant.</p>
          </InfoButton>
        }
      >
        <LogbookExport defaultFrom={`${now.slice(0, 4)}-01-01`} defaultTo={now} />
      </Card>
    </div>
  );
}
