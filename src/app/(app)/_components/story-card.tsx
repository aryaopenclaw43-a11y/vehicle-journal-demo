"use client";

import { Card, InfoButton } from "@/components/kit";
import { DailyCoverThumb } from "@/components/views/daily-cover-thumb";
import { money } from "@/lib/format";
import { useHideAmounts, usePrivacy } from "@/lib/motion-pref";
import type { Story, StoryLine } from "@/server/story";
import { EraMark } from "./time-rail";

function Line({ line, hidden }: { line: StoryLine; hidden: boolean }) {
  return (
    <>
      {line.map((b, i) => (typeof b === "string" ? <span key={`${i}-${b}`}>{b}</span> : <span key={`${i}-a`}>{hidden ? "$•••" : money(b.amt, true)}</span>))}
    </>
  );
}

/** The car's diary, the Sunday letter and the car's birthday, one quiet card. Written from templates and real numbers. */
export function StoryCard({ story, dayLabel }: { story: Story; dayLabel: string }) {
  const hide = useHideAmounts();
  const privacy = usePrivacy();
  const hidden = hide || privacy;
  const info = (
    <InfoButton title="The car's diary">
      <p>One to four short lines in the car&apos;s voice, built from templates and the real numbers of the day: sleep, drives, Uber trips, earnings entered for that day, charging and the evening battery. Nothing is invented, and a day with no data gets no entry. No AI writes it.</p>
    </InfoButton>
  );
  return (
    <div className="grid gap-3">
      {story.bday && (
        <Card title="A birthday" className="grid gap-1">
          {story.bday.map((l, i) => (
            <p key={i} className="t-serif text-[19px] leading-snug">
              <Line line={l} hidden={hidden} />
            </p>
          ))}
        </Card>
      )}
      {story.letter && (
        <Card title="Sunday letter" className="grid gap-2">
          <DailyCoverThumb day={story.letter.coverDay} />
          {story.letter.lines.map((l, i) => (
            <p key={i} className="t-serif text-[19px] leading-snug">
              <Line line={l} hidden={hidden} />
            </p>
          ))}
        </Card>
      )}
      {story.diary && (
        <Card title="The car's diary" subtitle={dayLabel} info={info}>
          <EraMark day={story.day} />
          <p className="t-serif text-[19px] leading-snug">
            {story.diary.map((l, i) => (
              <span key={i}>
                {i > 0 ? " " : ""}
                <Line line={l} hidden={hidden} />
              </span>
            ))}
          </p>
        </Card>
      )}
    </div>
  );
}
