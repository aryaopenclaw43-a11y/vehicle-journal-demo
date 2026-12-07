import { CheckCircle2, CircleAlert, Info } from "lucide-react";

import { Card } from "@/components/kit";
import { runAudit } from "@/server/audit";
import { TZ } from "@/server/journal-data";

export const dynamic = "force-dynamic";

const ICON = { ok: CheckCircle2, check: CircleAlert, info: Info } as const;
const TONE = { ok: "text-[var(--good,#45c27a)]", check: "text-[var(--warn,#e0a43a)]", info: "text-text-3" } as const;
const WORD = { ok: "Balances", check: "Look at this", info: "For your information" } as const;

export default async function TrustSettings() {
  const audit = await runAudit();
  const at = new Date(audit.at).toLocaleString("en-CA", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ });
  const checks = audit.rows.filter((r) => r.status === "check").length;
  return (
    <div className="grid gap-4">
      <h1 className="t-large-title">Trust and audit</h1>
      <Card title="Do the books balance?">
        <p className="t-subhead text-text-2">
          {checks === 0 ? "Everything checked below balances." : `${checks} ${checks === 1 ? "thing needs" : "things need"} a look.`} Run at {at} over the last {audit.windowDays} days. The audit only reads your data. It never corrects anything itself.
        </p>
        <ul className="mt-3 grid gap-2">
          {audit.rows.map((r) => {
            const Icon = ICON[r.status];
            return (
              <li key={r.id} className="flex gap-3 rounded-xl border bg-surface-1 p-3">
                <Icon className={`mt-0.5 size-5 shrink-0 ${TONE[r.status]}`} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="t-subhead font-semibold">
                    {r.label} <span className={`ml-1 text-xs font-normal ${TONE[r.status]}`}>{WORD[r.status]}</span>
                  </p>
                  <p className="t-subhead text-text-2">{r.detail}</p>
                  {r.href && r.status !== "ok" ? (
                    <a href={r.href} className="t-subhead text-champagne underline">
                      Open it
                    </a>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
      <Card title="Data doctor" href="/settings/trust/doctor" subtitle="Odd records in TeslaMate's data, with fixes you confirm and can undo" />
      <Card title="Expected entries" href="/settings/expected" subtitle="What should have been entered, how long to wait, and what counts" />
      <Card title="Assumptions" href="/settings/trust/assumptions" subtitle="What the Journal assumes, where to change it and how much it matters" />
      {audit.notChecked.length > 0 && (
        <Card title="Not checked yet">
          <ul className="grid gap-1">
            {audit.notChecked.map((n) => (
              <li key={n} className="t-subhead text-text-2">
                {n}
              </li>
            ))}
          </ul>
          <p className="t-subhead mt-2 text-text-3">These are not shown as green because they are not compared yet.</p>
        </Card>
      )}
    </div>
  );
}
