"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/kit/card";
import { formatFigure } from "@/lib/figure-format";
import { useDiscreet, useHideAmounts } from "@/lib/motion-pref";

const key = "journal-last-board-visit";
let previousVisit: number | undefined;
const sixHours = 6 * 3600_000;
type Digest = { drives: number; charges: number; entries: number; changes: { label: string; unit: string; value: number }[]; guardian: number | null; comparable: boolean };

export function SinceLastLook({ tracking = false }: { tracking?: boolean }) {
  const discreet = useDiscreet();
  const hide = useHideAmounts();
  const [since, setSince] = useState(0);
  const [digest, setDigest] = useState<Digest | null | undefined>(undefined);

  useEffect(() => {
    if (discreet) return;
    const visit = () => {
      if (document.hidden) return;
      try {
        const now = Date.now();
        const last = Number(localStorage.getItem(key));
        if (previousVisit === undefined || (last && now - last >= sixHours)) previousVisit = last;
        localStorage.setItem(key, String(now));
      } catch {
        previousVisit ??= 0;
      }
      setSince(previousVisit ?? 0);
    };
    visit();
    if (!tracking) return;
    const timer = window.setInterval(visit, 5 * 60_000);
    document.addEventListener("visibilitychange", visit);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visit);
    };
  }, [discreet, tracking]);

  const longAbsence = since > 0 && Date.now() - since >= sixHours && Date.now() - since < 370 * 86_400_000;
  useEffect(() => {
    if (tracking || discreet || !longAbsence) return;
    const controller = new AbortController();
    setDigest(undefined);
    void fetch(`/api/figure-digest?since=${since}`, { signal: controller.signal })
      .then((res) => res.ok ? res.json() as Promise<Digest> : null)
      .then(setDigest).catch(() => { if (!controller.signal.aborted) setDigest(null); });
    return () => controller.abort();
  }, [tracking, discreet, since, longAbsence]);

  if (tracking) return null;
  return <Card title="Since you last looked">
    {discreet ? <p>This digest is hidden in Privacy and Demo.</p> : !longAbsence ? <p>The digest appears after six hours away from the Board.</p> :
      digest === undefined ? <p role="status">Reading local activity…</p> : digest === null ? <p>The digest is temporarily unavailable.</p> : <div className="grid gap-2" data-private>
        <p>{digest.drives} completed {digest.drives === 1 ? "drive" : "drives"} · {digest.charges} completed {digest.charges === 1 ? "charge" : "charges"}</p>
        {!hide && <p>{digest.entries} new money {digest.entries === 1 ? "entry" : "entries"}</p>}
        {digest.guardian != null && digest.guardian > 0 && <Link className="inline-flex min-h-11 items-center text-champagne" href="/car/guardian">{digest.guardian} new Guardian {digest.guardian === 1 ? "notice" : "notices"}</Link>}
        {digest.comparable ? <ul className="grid gap-1 text-sm text-text-2">{digest.changes.filter((r) => !hide || !r.unit.startsWith("CAD")).map((r) => <li key={r.label}>{r.label} {r.value > 0 ? "+" : "−"}{formatFigure(Math.abs(r.value), r.unit)} since the closest saved snapshot.</li>)}</ul>
          : <p className="text-sm text-text-2">No figure snapshot was saved before that visit.</p>}
      </div>}
  </Card>;
}
