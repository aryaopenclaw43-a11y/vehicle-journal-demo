"use client";

import { useEffect, useState, useTransition } from "react";

import { Route } from "lucide-react";

import { Btn, Disclosure, Sheet } from "@/components/kit";
import { Row } from "@/components/kit/list";
import { useDiscreet } from "@/lib/motion-pref";
import type { ReachAnswer, ReachPlace } from "@/server/reach";

import { reachAnswerAction, reachPlacesAction } from "../reach-actions";

/** One question, not a planner: pick a place, get an estimated arrival battery there and back. */
export function CanIMakeItSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const privacy = useDiscreet();
  const [places, setPlaces] = useState<ReachPlace[] | null>(null);
  const [answer, setAnswer] = useState<(ReachAnswer & { label: string }) | { error: string; label: string } | null>(null);
  const [pending, run] = useTransition();
  // The sheet may be opened from outside (Quick add), so load when `open` turns on.
  useEffect(() => {
    if (open) run(async () => setPlaces(await reachPlacesAction()));
    // biome-ignore lint/correctness/useExhaustiveDependencies: only when it opens
  }, [open]);
  return (
    <Sheet open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setAnswer(null); }} title="Can I make it?">
      <div className="flex flex-col gap-3">
        {privacy ? (
          <p className="t-subhead text-text-2">Places are hidden in privacy mode.</p>
        ) : answer ? (
          <>
            <p className="t-footnote text-text-2">{answer.label}</p>
            {"error" in answer ? (
              <p role="alert" className="t-subhead text-text-2">{answer.error}</p>
            ) : (
              <>
                <p className="t-title-2 t-serif">{answer.headline}</p>
                {answer.lines.map((l) => (
                  <p key={l} className="t-subhead text-text-2">{l}</p>
                ))}
                <p className="t-footnote text-text-3">An estimate from your own drives. The “i” below shows what it used.</p>
                <Disclosure label="What this is based on">
                  <ul className="t-subhead grid gap-2 text-text-2">
                    {answer.basis.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </Disclosure>
              </>
            )}
            <Btn className="min-h-11" onClick={() => setAnswer(null)}>Pick another place</Btn>
          </>
        ) : (
          <>
            <p className="t-subhead text-text-2">Pick a saved place or a recent destination. Nothing is sent anywhere.</p>
            {!places || pending ? (
              <p className="t-subhead text-text-2">Loading places…</p>
            ) : places.length === 0 ? (
              <p className="t-subhead text-text-2">No saved places or recent destinations yet.</p>
            ) : (
              <div className="overflow-hidden rounded-[20px] border bg-surface-1">
                {places.map((p) => (
                  <Row key={p.key} label={p.label} onClick={() => run(async () => setAnswer({ ...(await reachAnswerAction(p.key)), label: p.label } as never))} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}

/** A button that opens the sheet, for pages. */
export function CanIMakeItButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Btn onClick={() => setOpen(true)}>
        <Route aria-hidden /> Can I make it?
      </Btn>
      <CanIMakeItSheet open={open} onOpenChange={setOpen} />
    </>
  );
}
