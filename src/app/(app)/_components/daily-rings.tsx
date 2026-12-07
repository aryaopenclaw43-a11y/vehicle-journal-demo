"use client";

import { Card, InfoButton, RingGauge } from "@/components/kit";
import { money } from "@/lib/format";
import { useHideAmounts, usePrivacy } from "@/lib/motion-pref";
import type { TodayNumbers } from "@/server/home";

/** Three small rings for today against the owner's own average day of the last 30. No outside goal is invented. */
export function DailyRings({ t }: { t: TodayNumbers }) {
  const hide = useHideAmounts();
  const privacy = usePrivacy();
  const hidden = hide || privacy;
  const pct = (v: number, a: number) => (a > 0 ? Math.min(100, (v / a) * 100) : 0);
  const per100 = t.km >= 3 && t.kwh > 0 ? (t.kwh / t.km) * 100 : null;
  const usual100 = t.avg.km > 0 && t.avg.kwh > 0 ? (t.avg.kwh / t.avg.km) * 100 : null;
  const rings = [
    { key: "km", title: "Driven", p: pct(t.km, t.avg.km), text: `${Math.round(t.km)} km`, sub: `usual ${Math.round(t.avg.km)} km`, tone: "info" as const },
    { key: "earn", title: "Earned", p: hidden ? 0 : pct(t.earned, t.avg.earned), text: hidden ? "$•••" : money(t.earned, false), sub: hidden ? "usual hidden" : `usual ${money(t.avg.earned, false)}`, tone: "accent" as const },
    { key: "eff", title: "Efficiency", p: per100 != null && usual100 != null ? Math.min(100, (usual100 / per100) * 100) : 0, text: per100 == null ? "–" : `${per100.toFixed(1)}`, sub: per100 == null ? "needs 3 km and a charge" : `kWh/100 km, usual ${usual100?.toFixed(1)}`, tone: "good" as const },
  ];
  return (
    <Card title="Today's rings" info={<InfoButton title="Daily rings"><p>Each ring fills toward your own average day of the last 30 days: kilometres, earnings entered for today, and efficiency (a full ring means as efficient as usual or better). Energy used is charging recorded today, so efficiency needs at least 3 km and some charging that day. There are no outside goals.</p></InfoButton>}>
      <div className="grid grid-cols-3 gap-2">
        {rings.map((r) => (
          <div key={r.key} className="grid justify-items-center gap-1 text-center">
            <RingGauge percent={r.p} size={92} stroke={9} tone={r.tone} label={`${r.title}: ${r.text}, ${Math.round(r.p)} percent of usual`}>
              <span className="t-subhead font-semibold">{Math.round(r.p)}%</span>
            </RingGauge>
            <p className="t-subhead font-medium">{r.text}</p>
            <p className="t-footnote text-text-2">{r.sub}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}
