"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Btn, Card, InfoButton, ProgressBar } from "@/components/kit";
import { awayNote } from "@/lib/away-mode";
import { money } from "@/lib/format";
import { useHideAmounts, usePrivacy } from "@/lib/motion-pref";
import { toast } from "@/lib/toast";
import type { Motivation } from "@/server/motivation";
import { startShift } from "../trips/earnings/actions";

const shiftHref = "/trips/shift";

export function TonightNudge({ data }: { data: Motivation }) {
  const hide = useHideAmounts();
  const privacy = usePrivacy();
  const hidden = hide || privacy;
  const cash = (value: number) => hidden ? "$•••" : money(value, true);
  const [pending, run] = useTransition();
  const router = useRouter();
  const { usual, goal, weekEarned, savedPerEvening, daysPerEvening, target } = data;
  const fill = savedPerEvening != null && target > 0 ? savedPerEvening / target * 100 : null;

  return (
    <Card title="Tonight’s nudge" info={
      <InfoButton title="Tonight’s estimate" changeHref="/money/playground" changeLabel="Open the Playground">
        <p>A usual evening is the median of completed shift days with daily earnings, using at least four recent days. The payoff estimate averages the days gained by adding one such evening per week.</p>
        <p>The share you put aside divided by the lump-sum target gives the percentage filled. Weekly progress uses earnings with tips through today.</p>
        {data.away > 0 && <p>Away mode: {awayNote(data.away)} in the last eight weeks. They are left out of the usual evening and the weekly-goal streak.</p>}
      </InfoButton>
    }>
      {usual.median == null ? (
        <>
          <p className="t-headline">{goal && goal > 0 ? `${cash(weekEarned)} of ${cash(goal)} this week` : "Set a weekly Uber goal whenever you’re ready."}</p>
          <p className="t-footnote mt-1 text-text-2">A usual evening will appear after four recent shift days have daily earnings.</p>
        </>
      ) : (
        <>
          <p className="t-headline">A usual evening is {cash(usual.median)}.</p>
          {!hidden && <p className="t-subhead mt-1 text-text-2">
            {daysPerEvening != null && <>At one extra evening a week, each brings the payoff estimate about {daysPerEvening.toFixed(1)} days closer. </>}
            {fill != null && fill > 0 && <>One evening adds about {fill.toFixed(1)}% of your {cash(target)} lump-sum target.</>}
          </p>}
        </>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {data.open ? <Btn asChild><Link href={shiftHref}>View shift</Link></Btn> :
          <Btn disabled={pending} onClick={() => run(async () => {
            const result = await startShift();
            if (result.ok) {
              toast.success(result.message);
              router.push(shiftHref);
            } else toast.error(result.message);
          })}>Start shift</Btn>}
        {(!goal || goal <= 0) && usual.median == null && <Btn asChild variant="plain"><Link href="/settings/trips">Set weekly goal</Link></Btn>}
      </div>
    </Card>
  );
}

export function MotivationProgress({ data }: { data: Motivation }) {
  const hide = useHideAmounts();
  const privacy = usePrivacy();
  const hidden = hide || privacy;
  const cash = (value: number) => hidden ? "$•••" : money(value, true);
  const { contribution, target, eveningsLeft, streak } = data;
  return (
    <div className="grid gap-2">
      {target > 0 && <Card className="p-3 md:p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="t-headline">Next lump sum</h3>
            <p className="t-subhead text-text-2">
              {cash(contribution)} of {cash(target)} to set aside this month
              {!hidden && eveningsLeft != null && <> · about {eveningsLeft} {eveningsLeft === 1 ? "evening" : "evenings"} to go</>}
            </p>
          </div>
          <InfoButton title="Next lump sum" math={[
            { label: "To set aside this month", value: cash(contribution) },
            { label: "Lump-sum target", value: cash(target) },
          ]}>
            <p>This is the Planner’s gas savings plus its saved share of recorded Uber earnings this month. It estimates what to move to the side account.</p>
            <p>The evenings estimate divides the gap by the savings from a usual evening at the current savings share.</p>
          </InfoButton>
        </div>
        {!hidden && <ProgressBar className="mt-2 motivation-lump-progress" value={Math.max(0, Math.min(1, contribution / target))} tone="accent" label="This month's estimated contribution toward the lump sum" />}
      </Card>}
      {streak >= 2 && <Card className="flex items-center justify-between gap-2 p-3 md:p-4">
        <p className="t-headline">{streak} weeks in a row at your weekly goal</p>
        <InfoButton title="Weekly rhythm"><p>This counts consecutive weeks when recorded earnings including tips met your current goal. This week counts once it reaches the goal.</p></InfoButton>
      </Card>}
    </div>
  );
}
