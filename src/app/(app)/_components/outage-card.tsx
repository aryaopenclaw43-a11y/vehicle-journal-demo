"use client";

import { useState, useTransition } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { Btn, Card, InfoButton } from "@/components/kit";
import { useDiscreet } from "@/lib/motion-pref";
import { toast } from "@/lib/toast";
import type { OutageCard } from "@/server/outage";

import { dismissOutage } from "../outage-actions";
import { EarningsSheet } from "../money/_components/entry-sheets";

/** After an outage: what the PC being off probably cost, and the existing fixes in one place. Every step is optional. */
export function OutageCardView({ o, today }: { o: OutageCard; today: string }) {
  const privacy = useDiscreet();
  const router = useRouter();
  const [pending, run] = useTransition();
  const [add, setAdd] = useState(false);
  if (privacy) return null;
  return (
    <Card title="The PC was off for a while" info={
      <InfoButton title="About outages">
        <p>{o.text} While the PC or Docker is off, TeslaMate and the Journal record nothing, so a drive, a charge or a shift in that time may be missing. These figures compare the last reading before with the first after. They are estimates of what might be missing, not proof.</p>
        <p>Outages usually come from Windows Update restarting the laptop, or from Docker Desktop not running when no one is signed in. Two things only you can do: set Windows active hours or pause updates, and keep Docker Desktop starting at sign-in. Nothing here changes any setting on the PC.</p>
      </InfoButton>
    }>
      <p className="t-headline">{o.text}</p>
      <ul className="t-subhead mt-2 grid gap-1 text-text-2">
        {o.km != null && <li>{o.km > 0.5 ? `The odometer moved ${o.km} km between the last reading before and the first after, so some driving may not be recorded.` : "The odometer did not move, so no driving was missed."}</li>}
        {o.bat && <li>Battery {o.bat.from}% before, {o.bat.to}% after.{o.charged ? " That rise suggests a charge that was not recorded." : ""}</li>}
        {o.shifts > 0 && <li>An Uber shift overlaps this time.</li>}
        {o.earnings > 0 && <li>Earnings you entered cover these days.</li>}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {o.charged && <Btn asChild><Link href="/charging">Add home energy</Link></Btn>}
        <Btn asChild><Link href="/trips?show=untagged">Tag a missing drive day</Link></Btn>
        <Btn onClick={() => setAdd(true)}>Add earnings</Btn>
        <Btn variant="plain" disabled={pending} onClick={() => run(async () => { const r = await dismissOutage(o.id); if (r.ok) { toast.success("Marked as handled"); router.refresh(); } else toast.error(r.message); })}>Nothing to add</Btn>
      </div>
      <EarningsSheet open={add} onOpenChange={setAdd} today={today} forDay={o.day} />
    </Card>
  );
}
