"use client";

import { useEffect, useTransition } from "react";

import { CircleAlert, Info, ShieldCheck } from "lucide-react";

import { Btn, Card, Disclosure, EmptyState, IconTile, List, Row, Switch } from "@/components/kit";
import { KINDS, type Kind, type Notice } from "@/lib/guardian";
import { toast } from "@/lib/toast";

import { dismissNotice, markGuardianSeen, setGuardianKind } from "./actions";

export type Item = { notice: Notice; first: string; firstLabel: string; dismissed: boolean };
const COLORS = ["var(--accent)", "var(--info)", "var(--good)", "var(--warn)"];
const SURE = { low: "Low confidence", medium: "Medium confidence", high: "High confidence" };

/** Four small lines, one per tire, in psi. A caption names each line and its latest value, so colour is not the only cue. */
function TireLines({ lines }: { lines: NonNullable<Notice["chart"]> }) {
  const all = lines.flatMap((l) => l.points);
  const lo = Math.min(...all) - 0.3;
  const hi = Math.max(...all) + 0.3;
  const w = 320;
  const h = 110;
  const n = lines[0]?.points.length ?? 0;
  const x = (i: number) => (n < 2 ? 0 : (i / (n - 1)) * (w - 8) + 4);
  const y = (v: number) => h - 6 - ((v - lo) / (hi - lo || 1)) * (h - 12);
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Daily tire pressure in psi: ${lines.map((l) => `${l.name} from ${l.points[0]} to ${l.points[n - 1]}`).join("; ")}`} className="h-28 w-full" preserveAspectRatio="none">
        {lines.map((l, i) => (
          <polyline key={l.name} vectorEffect="non-scaling-stroke" fill="none" stroke={COLORS[i]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={i === 3 ? "4 3" : undefined} points={l.points.map((v, j) => `${x(j)},${y(v)}`).join(" ")} />
        ))}
      </svg>
      <figcaption className="t-footnote mt-1 flex flex-wrap gap-x-4 gap-y-1 text-text-2">
        {lines.map((l, i) => (
          <span key={l.name} className="flex items-center gap-1.5">
            <span aria-hidden className="h-0.5 w-4 rounded" style={{ background: COLORS[i] }} />
            {l.name} {l.points[n - 1]} psi
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

function NoticeCard({ item, dim = false, sample = false }: { item: Item; dim?: boolean; sample?: boolean }) {
  const [pending, run] = useTransition();
  const n = item.notice;
  return (
    <Card className={dim ? "opacity-80" : undefined}>
      <div className="flex items-start gap-3">
        <IconTile icon={n.level === "warn" ? CircleAlert : Info} tone={n.level === "warn" ? "warn" : "info"} />
        <div className="min-w-0 flex-1">
          <h2 className="t-headline">{n.title}</h2>
          <p className="t-subhead mt-1 text-text-2">{n.detail}</p>
          <p className="t-footnote mt-2 text-text-3">
            {SURE[n.sure]} · first seen {item.firstLabel}
            {item.dismissed ? " · dismissed" : ""}
          </p>
        </div>
      </div>
      {n.chart && (
        <div className="mt-3">
          <TireLines lines={n.chart} />
        </div>
      )}
      <Disclosure label="What this is based on" className="mt-2">
        <p className="t-subhead text-text-2">{n.basis}</p>
        <p className="t-footnote mt-2 text-text-3">This is an estimate from your own history, not a diagnosis.</p>
      </Disclosure>
      {sample ? (
        <p className="t-subhead mt-3 text-text-2">Example, not your data. Shown only with the preview address.</p>
      ) : (
      <div className="mt-3 flex flex-wrap gap-2">
        {n.href && (
          <Btn asChild variant="plain">
            <a href={n.href}>Open</a>
          </Btn>
        )}
        <Btn
          disabled={pending}
          onClick={() =>
            run(async () => {
              const r = await dismissNotice(n.id, !item.dismissed);
              if (r.ok) toast.success(r.message);
              else toast.error(r.message);
            })
          }
        >
          {item.dismissed ? "Restore" : "Dismiss"}
        </Btn>
        <Btn
          disabled={pending}
          onClick={() =>
            run(async () => {
              const r = await setGuardianKind(n.kind, false);
              if (r.ok) toast.success("Muted. Turn it back on below.");
              else toast.error(r.message);
            })
          }
        >
          Mute this kind
        </Btn>
      </div>
      )}
    </Card>
  );
}

export function GuardianView({ active, earlier, coverage, enabled, sample = false }: { sample?: boolean; active: Item[]; earlier: Item[]; coverage: { kind: Kind; ok: boolean; text: string }[]; enabled: Record<Kind, boolean> }) {
  const [, run] = useTransition();
  // Opening the page counts as seeing the notices: Needs attention on Home shows each one only once.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per visit
  useEffect(() => {
    if (active.length && !sample) void markGuardianSeen();
  }, []);
  const live = active.filter((a) => !a.dismissed && enabled[a.notice.kind]);
  const quiet = active.filter((a) => a.dismissed || !enabled[a.notice.kind]);
  return (
    <>
      {live.length === 0 ? (
        <EmptyState icon={ShieldCheck}>
          Nothing has drifted from the car&apos;s own normal. Guardian only speaks up when it has enough history to compare, so a quiet page is also what you see while data is still building. The list below shows what each watch has so far.
        </EmptyState>
      ) : (
        <div className="grid gap-3">
          {live.map((a) => (
            <NoticeCard key={a.notice.id} item={a} sample={sample} />
          ))}
        </div>
      )}

      <List heading="What Guardian watches">
        {KINDS.map((k) => {
          const c = coverage.find((x) => x.kind === k.kind);
          return (
            <Row
              key={k.kind}
              label={k.label}
              sub={`${k.help} ${c ? `${c.ok ? "Enough data: " : "Not enough data yet: "}${c.text}.` : ""}`}
              right={
                <Switch
                  aria-label={`Watch for ${k.label.toLowerCase()}`}
                  checked={enabled[k.kind]}
                  onCheckedChange={(v) =>
                    run(async () => {
                      const r = await setGuardianKind(k.kind, v);
                      if (r.ok) toast.success(r.message);
                      else toast.error(r.message);
                    })
                  }
                />
              }
            />
          );
        })}
      </List>

      {(earlier.length > 0 || quiet.length > 0) && (
        <section aria-label="Earlier notices" className="grid gap-3">
          <h2 className="t-title-3">Earlier and dismissed</h2>
          {[...quiet, ...earlier].map((a) => (
            <NoticeCard key={a.notice.id} item={a} dim />
          ))}
        </section>
      )}
    </>
  );
}
