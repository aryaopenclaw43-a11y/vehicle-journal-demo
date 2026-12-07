import { ShieldCheck, TriangleAlert } from "lucide-react";

import { EmptyState, InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { List, Row } from "@/components/kit/list";
import { type DataGap, getDataGaps } from "@/server/data-gaps";
import { getHealthLines, type HealthState } from "@/server/health";
import { getOutageList } from "@/server/outage";
import { TZ } from "@/server/journal-data";

const when = (d: Date) => d.toLocaleString("en-CA", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ });
const length = (m: number) => (m < 90 ? `${m} min` : m < 2880 ? `${(m / 60).toFixed(1)} h` : `${Math.round(m / 1440)} days`);

/** A6: every hole in the data, newest first. */
export async function DataGaps() {
  let gaps: DataGap[] | null = null;
  try {
    gaps = await getDataGaps(365);
  } catch {
    gaps = null;
  }
  return (
    <Card
      title="Data gaps"
      subtitle="Times nothing was recorded, over the last year"
      info={
        <InfoButton title="Data gaps">
          <p>
            Docker on this PC sometimes stops, and nothing is saved while it is stopped. A gap is more than 30 minutes with no saved position while the car was not asleep or out of reach, or more than 30 minutes with no entry in the
            journal's own 15-minute log. The same days are shaded on the Drives chart.
          </p>
        </InfoButton>
      }
    >
      {gaps == null ? (
        <EmptyState>Could not read the gaps just now. Try again in a moment.</EmptyState>
      ) : gaps.length === 0 ? (
        <EmptyState icon={ShieldCheck}>No gaps found. Everything was recorded.</EmptyState>
      ) : (
        <List>
          {gaps.slice(0, 60).map((g) => (
            <Row key={`${g.source}-${g.start.toISOString()}`} label={`${when(g.start)} to ${when(g.end)}`} sub={g.source === "teslamate" ? "TeslaMate positions" : "Journal 15-minute log"} value={length(g.minutes)} />
          ))}
        </List>
      )}
    </Card>
  );
}

type RestoreResult = { at: string; ok: boolean; message: string; file: string | null; counts: Record<string, number> | null };

/** S4: the result of the last restore test. The dashboard cannot run it (it has no database tools); you run a script. */
export async function RestoreTest() {
  let r: RestoreResult | null = null;
  try {
    const { readFile } = await import("node:fs/promises");
    r = JSON.parse((await readFile("/demo-status/last-restore-test.json", "utf8")).replace(/^\uFEFF/, "")) as RestoreResult;
  } catch {
    r = null;
  }
  const hours = r ? (Date.now() - new Date(r.at).getTime()) / 3_600_000 : null;
  const stale = hours != null && hours > 24 * 35;
  return (
    <Card
      title="Restore test"
      subtitle="Proof that last night's backup can be opened"
      info={
        <InfoButton title="Restore test">
          <p>
            A backup you have never opened is only a hope. The script restores the newest nightly backup into a throwaway database, counts the rows in five key tables, then deletes the throwaway database. It never touches the real one.
            The dashboard cannot run it itself, because it has no database tools by design.
          </p>
        </InfoButton>
      }
    >
      {r == null ? (
        <EmptyState icon={TriangleAlert}>No restore test has been run yet.</EmptyState>
      ) : (
        <>
          <p className="t-body">
            {r.ok ? "Passed" : "Failed"} on {when(new Date(r.at))}
            {stale ? " That was over a month ago; run it again." : ""}
          </p>
          <p className="t-footnote mt-1 text-text-2">{r.message}</p>
          {r.counts && (
            <List className="mt-3">
              {Object.entries(r.counts).map(([t, n]) => (
                <Row key={t} label={t} value={n.toLocaleString("en-CA")} />
              ))}
            </List>
          )}
        </>
      )}
      <p className="t-footnote mt-3 text-text-2">To run it, open PowerShell on this PC and paste:</p>
    </Card>
  );
}

const DOT: Record<HealthState, string> = { ok: "bg-good", warn: "bg-warn", bad: "bg-bad", na: "bg-text-3" };
const WORD: Record<HealthState, string> = { ok: "Fine", warn: "Needs a look", bad: "Needs action", na: "Not available" };

/** U5: a green, amber or red line for each thing that can quietly break. */
export async function HealthLines() {
  const lines = await getHealthLines().catch(() => null);
  if (!lines) return <EmptyState>Could not run the checks just now. Reload in a moment.</EmptyState>;
  const bad = lines.filter((l) => l.state === "bad").length;
  const warn = lines.filter((l) => l.state === "warn").length;
  return (
    <List heading={bad ? `${bad} need action` : warn ? `${warn} need a look` : "Everything is fine"} footer="Each line that is not green says what to do. Checked each time you open this page.">
      {lines.map((l) => (
        <Row
          key={l.id}
          label={
            <span className="flex items-center gap-2">
              <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${DOT[l.state]}`} />
              {l.label}
              <span className="sr-only">: {WORD[l.state]}</span>
            </span>
          }
          sub={l.state === "ok" || !l.fix ? undefined : l.fix}
          value={l.value}
        />
      ))}
    </List>
  );
}

/** A2: every outage of the last year, whether it was handled, and the uptime for this and last month. */
export async function Outages() {
  let data: Awaited<ReturnType<typeof getOutageList>> | null = null;
  try {
    data = await getOutageList();
  } catch {
    data = null;
  }
  return (
    <Card
      title="Outages"
      subtitle="Times the PC or Docker was off for an hour or more"
      info={
        <InfoButton title="Outages">
          <p>An outage is a stretch of an hour or more when nothing was recorded. It is the data gaps above, merged when TeslaMate and the Journal both stopped. Uptime is the share of the month outside any outage.</p>
          <p>Why they happen: Windows Update restarts the laptop, and Docker Desktop only runs while a user is signed in. Two things only you can do: set active hours (or pause updates) in Windows Update settings, and make Docker Desktop start at sign-in. The Journal changes nothing on the PC.</p>
        </InfoButton>
      }
    >
      {data == null ? (
        <EmptyState>Could not read the outages just now.</EmptyState>
      ) : (
        <>
          <p className="t-subhead text-text-2">
            {data.uptime.map((u) => `${u.label}: ${u.pct == null ? "no data" : `${u.pct.toFixed(1)}% up`}`).join(" · ")}
          </p>
          {data.outages.length === 0 ? (
            <EmptyState icon={ShieldCheck}>No outage of an hour or more in the last year.</EmptyState>
          ) : (
            <List className="mt-3">
              {data.outages.slice(0, 40).map((o) => (
                <Row key={o.id} label={o.label} sub={o.handled ? "Handled" : "Not marked as handled"} value={o.length} />
              ))}
            </List>
          )}
        </>
      )}
    </Card>
  );
}
