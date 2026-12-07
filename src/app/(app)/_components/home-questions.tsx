"use client";

import { ChevronRight } from "lucide-react";

import { Card } from "@/components/kit";
import { questionLabel, type QuestionInfo } from "@/server/questions/types";

export function HomeQuestions({ questions }: { questions: QuestionInfo[] }) {
  function open(id?: string) {
    window.dispatchEvent(new CustomEvent("open-questions", { detail: id }));
  }

  return (
    <Card title="Questions">
      {questions.length > 0 && (
        <ul className="divide-y divide-separator">
          {questions.map((q) => (
            <li key={q.id}>
              <button
                type="button"
                onClick={() => open(q.id)}
                className="press t-body flex min-h-11 w-full items-center justify-between gap-2 rounded-[10px] p-2 text-left hover:bg-surface-3"
              >
                {questionLabel(q.text)}
                <ChevronRight className="size-5 shrink-0 text-text-2" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => open()}
        className="press t-subhead inline-flex min-h-11 items-center rounded-[10px] px-2 font-semibold text-champagne hover:bg-surface-3"
      >
        Browse questions
      </button>
    </Card>
  );
}
