"use client";

import { useTransition } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { Btn, Card, InfoButton } from "@/components/kit";
import { toast } from "@/lib/toast";
import type { ChecklistState } from "@/server/care";

import { dismissChecklist, tickItem } from "../car/care/actions";

/** "Ready for winter?" from October 1, and a short spring list from April 15. Ticks are kept per season. */
export function SeasonChecklist({ c }: { c: ChecklistState }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  const winter = c.kind === "winter";
  return (
    <Card
      title={winter ? "Ready for winter?" : "Ready for spring?"}
      subtitle={`${c.items.filter((i) => i.done).length} of ${c.items.length} done`}
      info={<InfoButton title="Season checklist"><p>{winter ? "A short list for the cold months, from October 1." : "A short list for the warmer months, from April 15."} Ticks are kept for this season only. The card goes away when everything is ticked, or when you dismiss it.</p></InfoButton>}
    >
      <ul className="grid gap-1">
        {c.items.map((i) => (
          <li key={i.id} className="flex min-h-11 items-center gap-3">
            <input id={`cl-${i.id}`} type="checkbox" checked={i.done} disabled={pending} onChange={(e) => run(async () => { const r = await tickItem(c.season, i.id, e.target.checked); if (r.ok) router.refresh(); else toast.error(r.message); })} className="size-6" />
            <label htmlFor={`cl-${i.id}`} className="t-subhead flex min-h-11 flex-1 items-center">{i.label}</label>
            {i.href && <Link href={i.href} className="press t-footnote inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2 text-champagne">Open</Link>}
          </li>
        ))}
      </ul>
      <div className="mt-2">
        <Btn variant="plain" disabled={pending} onClick={() => run(async () => { const r = await dismissChecklist(c.season); if (r.ok) router.refresh(); else toast.error(r.message); })}>Dismiss for this season</Btn>
      </div>
    </Card>
  );
}
