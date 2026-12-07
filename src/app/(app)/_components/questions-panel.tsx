"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { ChevronLeft, ChevronRight, Star } from "lucide-react";

import { SelectMenu } from "@/components/kit";
import { toast } from "@/lib/toast";
import type { Answer } from "@/server/ask";
import { CATEGORIES, type Category, findQuestions, questionLabel, type QuestionInfo } from "@/server/questions/types";

import { askLibrary, loadLibrary, pinQuestion } from "../ask-actions";
import { AnswerCard } from "./answer-card";

type Lib = Awaited<ReturnType<typeof loadLibrary>>;
type View = { kind: "cats" } | { kind: "list"; cat: Category } | { kind: "ask"; q: QuestionInfo; from: View };

const TAGS = [
  { value: "uber", label: "Uber" },
  { value: "family", label: "Family" },
  { value: "personal", label: "Personal" },
  { value: "none", label: "Untagged" },
];

/** The question text with its blank filled in by the current choice. */
function fill(q: QuestionInfo, period: string, place: string, tag: string) {
  return q.text
    .replace("{period}", () => period)
    .replace("{place}", () => place || "…")
    .replace("{tag}", () => tag);
}

/**
 * The question library: categories, then questions, then one answer. One tap asks. A blank is a chip the owner can
 * change; it starts at a sensible default so the first tap always gives an answer.
 */
export function QuestionsPanel({
  filter,
  onOpen,
  questions,
  initialId,
}: {
  filter: string;
  onOpen: (href: string) => void;
  questions: QuestionInfo[];
  initialId?: string;
}) {
  const initial = questions.find((question) => question.id === initialId);
  const [lib, setLib] = useState<Lib | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<View>(
    initial ? { kind: "ask", q: initial, from: { kind: "cats" } } : { kind: "cats" },
  );
  const backFocus = useRef<HTMLButtonElement | null>(null);
  const setPrefs = useCallback((prefs: Lib["prefs"]) => {
    setLib((current) => current && { ...current, prefs });
  }, []);

  useEffect(() => {
    let dead = false;
    loadLibrary()
      .then((l) => !dead && setLib(l))
      .catch(() => !dead && setFailed(true));
    return () => {
      dead = true;
    };
  }, []);

  const hits = findQuestions(questions, filter);

  if (failed)
    return <p className="t-subhead px-2 py-3 text-bad">The questions could not load. Close this and try again.</p>;
  if (!lib) return <p className="t-subhead px-2 py-3 text-text-2">Loading the questions...</p>;

  function openQuestion(q: QuestionInfo, trigger: HTMLButtonElement) {
    backFocus.current = trigger;
    setView({ kind: "ask", q, from: view });
  }

  if (view.kind === "ask") {
    // G6 (23): arrows step through the pinned questions when this one is pinned.
    const pins = lib.prefs.pinned.flatMap((id) => questions.filter((x) => x.id === id));
    const at = pins.findIndex((x) => x.id === view.q.id);
    const go = (n: number) => () => setView({ kind: "ask", q: pins[n], from: view.from });
    return (
      <AskView
        key={view.q.id}
        onPrev={at > 0 ? go(at - 1) : undefined}
        onNext={at >= 0 && at < pins.length - 1 ? go(at + 1) : undefined}
        lib={lib}
        q={view.q}
        setPrefs={setPrefs}
        back={() => {
          setView(view.from);
          const id = backFocus.current?.dataset.question;
          requestAnimationFrame(() => {
            const target = [...document.querySelectorAll<HTMLButtonElement>("button[data-question]")].find(
              (button) => button.dataset.question === id,
            );
            target?.focus();
          });
        }}
        onOpen={onOpen}
      />
    );
  }

  if (filter.trim())
    return <QuestionList items={hits} empty={`No question matches "${filter}".`} onPick={openQuestion} />;

  if (view.kind === "list") {
    const cat = CATEGORIES.find((c) => c.id === view.cat);
    return (
      <div className="flex flex-col gap-1">
        <Back label="Questions" onClick={() => setView({ kind: "cats" })} />
        <h2 className="t-headline px-2 pb-1">{cat?.title}</h2>
        <QuestionList
          items={questions.filter((q) => q.category === view.cat)}
          empty="No questions here yet."
          onPick={openQuestion}
        />
      </div>
    );
  }

  const byId = new Map(questions.map((q) => [q.id, q]));
  const saved = (ids: string[]) =>
    ids.flatMap((id) => {
      const q = byId.get(id);
      return q ? [q] : [];
    });
  const pinned = saved(lib.prefs.pinned);
  const recent = saved(lib.prefs.recent.filter((id) => !lib.prefs.pinned.includes(id)));
  return (
    <div className="flex flex-col gap-3">
      {pinned.length > 0 && (
        <section>
          <h2 className="t-headline px-2">Pinned</h2>
          <QuestionList items={pinned} empty="" onPick={openQuestion} />
        </section>
      )}
      {recent.length > 0 && (
        <section>
          <h2 className="t-headline px-2">Recent</h2>
          <QuestionList items={recent} empty="" onPick={openQuestion} />
        </section>
      )}
      <ul className="flex flex-col gap-1" aria-label="Question categories">
        {CATEGORIES.map((c) => {
          const n = questions.filter((q) => q.category === c.id).length;
          if (!n) return null;
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => setView({ kind: "list", cat: c.id })}
                className="press t-body flex min-h-11 w-full items-center justify-between gap-3 rounded-[12px] px-3 text-left hover:bg-surface-3"
              >
                <span>{c.title}</span>
                <span className="t-footnote flex items-center gap-1 text-text-3">
                  {n}
                  <ChevronRight className="size-[18px]" aria-hidden />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Back({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="press t-body -ml-1 inline-flex min-h-11 w-fit items-center gap-0.5 rounded-[12px] pr-3 pl-1 text-champagne"
    >
      <ChevronLeft className="size-[22px]" strokeWidth={1.75} aria-hidden />
      {label}
    </button>
  );
}

function QuestionList({
  items,
  empty,
  onPick,
}: {
  items: QuestionInfo[];
  empty: string;
  onPick: (q: QuestionInfo, trigger: HTMLButtonElement) => void;
}) {
  if (!items.length) return <p className="t-subhead px-2 py-3 text-text-2">{empty}</p>;
  return (
    <ul className="flex flex-col" aria-label="Questions">
      {items.map((q) => (
        <li key={q.id}>
          <button
            type="button"
            data-question={q.id}
            onClick={(e) => onPick(q, e.currentTarget)}
            className="press t-body flex min-h-11 w-full items-center justify-between gap-3 rounded-[12px] px-3 py-2 text-left hover:bg-surface-3"
          >
            <span>{questionLabel(q.text)}</span>
            <ChevronRight className="size-[18px] shrink-0 text-text-3" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}

function AskView({
  lib,
  q,
  back,
  onOpen,
  setPrefs,
  onPrev,
  onNext,
}: {
  onPrev?: () => void;
  onNext?: () => void;
  lib: Lib;
  q: QuestionInfo;
  back: () => void;
  onOpen: (href: string) => void;
  setPrefs: (prefs: Lib["prefs"]) => void;
}) {
  const [period, setPeriod] = useState(q.defaultPeriod);
  const [place, setPlace] = useState(
    (q.id === "place-home-duration"
      ? lib.places.find((name) => name.toLowerCase() !== "home")
      : lib.places.find((name) => name.toLowerCase() === "home")) ??
      lib.places[0] ??
      "",
  );
  const [tag, setTag] = useState("uber");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [saving, setSaving] = useState(false);
  const opening = useRef(true);
  const heading = useRef<HTMLHeadingElement>(null);
  const pinned = lib.prefs.pinned.includes(q.id);

  useEffect(() => {
    heading.current?.scrollIntoView({ block: "nearest" });
    heading.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    let dead = false;
    setAnswer(null);
    askLibrary(q.id, { period, place, tag }, opening.current)
      .then((result) => {
        if (dead) return;
        opening.current = false;
        setAnswer(result.answer);
        if (result.prefs) setPrefs(result.prefs);
        if (result.historyFailed) toast.error("Recent questions could not be saved");
      })
      .catch(() => {
        if (!dead)
          setAnswer({ ok: true, headline: "Could not work that out just now.", lines: ["Try again in a moment."] });
      });
    return () => {
      dead = true;
    };
  }, [q.id, period, place, tag, setPrefs]);

  const option = lib.periods.find((p) => p.value === period);
  const periodLabel = option?.group ? `in ${option.label}` : (option?.label ?? "…").toLowerCase();
  const tagLabel = TAGS.find((t) => t.value === tag)?.label ?? tag;

  async function togglePin() {
    setSaving(true);
    try {
      const prefs = await pinQuestion(q.id, !pinned);
      if (prefs) setPrefs(prefs);
      else toast.error("Pin could not be saved");
    } catch {
      toast.error("Pin could not be saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <Back label="Back" onClick={back} />
        <button
          type="button"
          aria-label={pinned ? "Unpin question" : "Pin question"}
          aria-pressed={pinned}
          disabled={saving || answer == null}
          onClick={togglePin}
          className="press grid size-11 place-items-center rounded-full text-champagne hover:bg-surface-3"
        >
          <Star className={pinned ? "size-5 fill-current" : "size-5"} aria-hidden />
        </button>
      </div>
      <h2 ref={heading} tabIndex={-1} className="t-title-2 px-1 outline-none">
        {fill(q, periodLabel, place, tagLabel)}
      </h2>
      {(q.blank === "period" || q.withPeriod) && (
        <SelectMenu label="Period" value={period} onChange={setPeriod} options={lib.periods} className="w-full" />
      )}
      {q.blank === "place" &&
        (lib.places.length ? (
          <SelectMenu
            label="Place"
            value={place}
            onChange={setPlace}
            options={lib.places.map((p) => ({ value: p, label: p }))}
            className="w-full"
          />
        ) : (
          <p className="t-footnote text-text-2">No places yet.</p>
        ))}
      {q.blank === "tag" && <SelectMenu label="Tag" value={tag} onChange={setTag} options={TAGS} className="w-full" />}
      {answer == null ? (
        <p className="t-subhead px-1 text-text-2">Working it out...</p>
      ) : answer.ok ? (
        <AnswerCard answer={answer} onOpen={onOpen} onPrev={onPrev} onNext={onNext} />
      ) : (
        <p className="t-subhead px-1 text-text-2">That question is not available.</p>
      )}
    </div>
  );
}
