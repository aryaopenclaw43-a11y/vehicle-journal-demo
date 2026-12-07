"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import { Disclosure, Receipt } from "@/components/kit";
import type { Answer } from "@/server/ask";

/** One answer: a headline, a few supporting lines, "Show the math", and a link to the page where the number lives. */
export function AnswerCard({ answer, onOpen, onPrev, onNext }: { answer: Extract<Answer, { ok: true }>; onOpen: (href: string) => void; onPrev?: () => void; onNext?: () => void }) {
  return (
    // G6 (23): an oracle card, a large glass card with the answer in display type. The answer itself is untouched.
    <div role="status" className={`oracle material rounded-[24px] p-5 md:p-6 ${answer.notRecorded ? "opacity-90" : ""}`}>
      <p className="t-title-1 text-balance">{answer.headline}</p>
      {answer.lines.slice(0, 4).map((l) => (
        <p key={l} className="t-footnote mt-1 text-text-2">
          {l}
        </p>
      ))}
      {answer.math && answer.math.length > 0 && (
        <Disclosure label="Show the math" className="mt-1">
          <Receipt rows={answer.math} />
        </Disclosure>
      )}
      {answer.href && (
        <button type="button" className="press t-subhead mt-1 inline-flex min-h-11 items-center font-semibold text-champagne" onClick={() => onOpen(answer.href as string)}>
          Open the page
        </button>
      )}
      {answer.mapHref && <button type="button" className="press t-subhead ml-3 mt-1 min-h-11 font-semibold text-champagne" onClick={()=>onOpen(answer.mapHref!)}>Open on the map</button>}
      {(onPrev ?? onNext) && (
        <div className="mt-2 flex items-center justify-between border-t border-separator pt-2">
          <button type="button" aria-label="Previous pinned question" disabled={!onPrev} onClick={onPrev} className="press grid size-11 place-items-center rounded-full border disabled:opacity-30">
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <span className="t-footnote text-text-2">Pinned questions</span>
          <button type="button" aria-label="Next pinned question" disabled={!onNext} onClick={onNext} className="press grid size-11 place-items-center rounded-full border disabled:opacity-30">
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
