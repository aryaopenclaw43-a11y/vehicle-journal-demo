"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { useRouter } from "next/navigation";

import { ListChecks, MessageCircleQuestion, Search } from "lucide-react";

import { Sheet } from "@/components/kit";
import { cn } from "@/lib/cn";
import { destinations } from "./destinations";
import { useHiddenViews } from "@/lib/touches";
import { useDiscreet } from "@/lib/motion-pref";
import { parsePlainDate } from "@/lib/plain-dates";
import { useHistoricalDate } from "@/lib/use-historical-date";
import type { Answer } from "@/server/ask";

import { askQuestion } from "../ask-actions";
import { findMind } from "../mind/actions";
import { AnswerCard } from "./answer-card";
import { FOCUS_CARD } from "./card-focus";
import { OPEN_BESIDE, useCanOpenBeside } from "./side-by-side";
import { QuestionsPanel } from "./questions-panel";
import { findQuestions, questionLabel, type QuestionInfo } from "@/server/questions/types";

type Item = { id: string; label: string; hint: string; keywords: string; href?: string; run?: () => void };

/** Search button in the top bar. Ctrl+K (or Cmd+K) opens it from any page. */
export function CommandBar({ questions }: { questions: QuestionInfo[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [asking, setAsking] = useState(false);
  // Part B: the question library replaces the results while it is open.
  const [lib, setLib] = useState(false);
  const [initialId, setInitialId] = useState<string>();
  const [libraryKey, setLibraryKey] = useState(0);
  const [noteMatches,setNoteMatches]=useState<{query:string;rows:Awaited<ReturnType<typeof findMind>>}>({query:"",rows:[]});
  const router = useRouter();
  const discreet = useDiscreet();
  const canOpenBeside = useCanOpenBeside();
  const hiddenViews = useHiddenViews();
  const historicalDate = useHistoricalDate(q, open && !lib);
  const lookingUpDate = historicalDate !== null;
  useEffect(()=>{
    const query=q.trim();
    if(!open || lib || discreet || lookingUpDate || query.length<2) return;
    let dead=false;
    const wait=window.setTimeout(()=>{
      void findMind(query).then(rows=>{if(!dead)setNoteMatches({query,rows});}).catch(()=>undefined);
    },230);
    return()=>{dead=true;window.clearTimeout(wait);};
  },[open,lib,q,discreet,lookingUpDate]);
  const runAsk = useCallback(async (text: string) => {
    setAsking(true);
    setAnswer(null);
    try {
      setAnswer(await askQuestion(text));
    } catch {
      setAnswer({ ok: true, headline: "Could not work that out just now.", lines: ["Try again in a moment."] });
    } finally {
      setAsking(false);
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    // The top bar's Questions button opens this sheet straight into the library.
    const onQuestions = (event: Event) => {
      setInitialId(event instanceof CustomEvent && typeof event.detail === "string" ? event.detail : undefined);
      setLibraryKey((key) => key + 1);
      setOpen(true);
      setLib(true);
      setQ("");
      setAnswer(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-questions", onQuestions);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-questions", onQuestions);
    };
  }, []);

  const items = useMemo<Item[]>(
    () => [
      ...destinations.map((item) => ({
        id: item.id,
        label: item.title,
        hint: item.view && hiddenViews.includes(item.view) ? `${item.area} · Hidden in Simple mode` : item.area,
        keywords: `${item.description} ${item.keywords}`,
        href: item.href,
      })),
      { id: "a-focus-card", label: "Focus card", hint: "Action", keywords: "fullscreen enlarge card", run: () => window.dispatchEvent(new Event(FOCUS_CARD)) },
      ...(canOpenBeside ? [{ id: "a-open-beside", label: "Open beside", hint: "Action", keywords: "split second page compare", run: () => window.dispatchEvent(new Event(OPEN_BESIDE)) }] : []),
      {
        id: "a-wish",
        label: "Jot an idea",
        hint: "Action",
        keywords: "wish idea suggestion backlog",
        run: () => window.dispatchEvent(new Event("open-wish")),
      },
    ],
    [hiddenViews, canOpenBeside],
  );
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = words.length
      ? items.filter((i) => words.every((w) => `${i.label} ${i.hint} ${i.keywords}`.toLowerCase().includes(w)))
      : items.slice(0, 12);
    const out = list;
    const matches = findQuestions(questions, q)
      .slice(0, 8)
      .map(
        (question): Item => ({
          id: `question-${question.id}`,
          label: questionLabel(question.text),
          hint: "Questions library",
          keywords: question.keywords,
          run: () => {
            setInitialId(question.id);
            setLibraryKey((key) => key + 1);
            setQ("");
            setLib(true);
          },
        }),
      );
    const noteItems:Item[]=!discreet && noteMatches.query===q.trim()?noteMatches.rows.map(n=>({id:`mind-${n.id}`,label:n.title,hint:"Vault note",keywords:"",href:`/mind?note=${encodeURIComponent(n.id)}`})):[];
    const when = historicalDate && "day" in historicalDate
      ? historicalDate.day
      : parsePlainDate(q, new Date().toLocaleDateString("en-CA", { timeZone: "UTC" }));
    const dateItems: Item[] = when
      ? [{ id: `date-${when}`, label: `Open ${new Date(`${when}T12:00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" })} in the Time Machine`, hint: historicalDate ? "Recorded date" : "Date", keywords: "", href: `/?day=${when}` }]
      : [];
    const results = [...dateItems, ...out, ...matches, ...noteItems];
    // U1: a plain question can be asked from here. It goes first when the words read like a question.
    const text = q.trim();
    if (!historicalDate && text.split(/\s+/).length >= 3) {
      const ask: Item = {
        id: "ask",
        label: `Ask: ${text}`,
        hint: "Question",
        keywords: "",
        run: () => void runAsk(text),
      };
      return /^(how|what|when|which|did|do|total|much|many)\b|\?$/i.test(text) ? [ask, ...results] : [...results, ask];
    }
    return results;
  }, [items, q, questions, runAsk,noteMatches,discreet,historicalDate]);
  const searchAttributes = lib
    ? { type: "search" }
    : ({
        role: "combobox",
        "aria-expanded": true,
        "aria-controls": "command-list",
        "aria-activedescendant": shown[at] ? `cmd-${shown[at].id}` : undefined,
      } as const);

  function go(i: Item | undefined) {
    if (!i) return;
    if (i.id === "ask" || i.id.startsWith("question-")) return i.run?.();
    setOpen(false);
    if (i.href) router.push(i.href);
    else i.run?.();
  }

  return (
    <>
      <button
        type="button"
        aria-label="Find anything"
        title="Search (Ctrl+K)"
        onClick={() => {
          setOpen(true);
          setLib(false);
          setInitialId(undefined);
          setQ("");
          setAt(0);
          setAnswer(null);
        }}
        className="press inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-2 text-text-2 hover:bg-surface-3 min-[1200px]:border"
      >
        <Search className="size-[22px]" strokeWidth={1.75} aria-hidden />
        <span className="hidden text-sm min-[1200px]:inline">Find anything</span>
      </button>
      <Sheet
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (o) {
            setQ("");
            setAt(0);
            setAnswer(null);
            setLib(false);
          }
        }}
        title="Find anything"
        hideTitle
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <label className="relative block min-w-0 flex-1">
              <span className="sr-only">Search pages and actions</span>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-3"
                strokeWidth={1.75}
                aria-hidden
              />
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setAt(0);
                  setAnswer(null);
                }}
                onKeyDown={(e) => {
                  if (lib) return;
                  if (e.key === "ArrowDown") e.preventDefault(), setAt((a) => Math.max(0, Math.min(shown.length - 1, a + 1)));
                  else if (e.key === "ArrowUp") e.preventDefault(), setAt((a) => Math.max(0, a - 1));
                  else if (e.key === "Enter") e.preventDefault(), !lib && go(shown[at]);
                }}
                placeholder="Search, or ask a question"
                {...searchAttributes}
                className="t-body min-h-12 w-full rounded-[14px] border bg-surface-2 pr-3 pl-11 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              />
            </label>
            <button
              type="button"
              aria-pressed={lib}
              onClick={() => {
                setLib((v) => !v);
                setInitialId(undefined);
                setAnswer(null);
              }}
              className={cn(
                "press t-subhead inline-flex min-h-12 shrink-0 items-center gap-2 rounded-[14px] border px-3 font-medium",
                lib ? "bg-champagne text-on-accent" : "bg-surface-2 hover:bg-surface-3",
              )}
            >
              <ListChecks className="size-5" aria-hidden />
              Questions
            </button>
          </div>
          {lib && (
            <QuestionsPanel
              key={libraryKey}
              questions={questions}
              initialId={initialId}
              filter={q}
              onOpen={(href) => (setOpen(false), router.push(href))}
            />
          )}
          {!lib && (asking || answer) && (
            <div
              role={asking || answer?.ok ? undefined : "status"}
              className={asking || !answer?.ok ? "rounded-[16px] border bg-surface-2 p-4" : undefined}
            >
              {asking ? (
                <p className="t-subhead text-text-2">Working it out...</p>
              ) : answer?.ok ? (
                <AnswerCard answer={answer} onOpen={(href) => (setOpen(false), router.push(href))} />
              ) : (
                <>
                  <p className="t-headline">I did not understand that one.</p>
                  <p className="t-footnote mt-1 text-text-2">
                    Name what you want (spend, km, earnings or kWh) and when. Try one of these:
                  </p>
                  <ul className="mt-2 flex flex-col gap-1">
                    {(answer?.ok === false ? answer.examples : []).map((ex) => (
                      <li key={ex}>
                        <button
                          type="button"
                          className="press t-subhead flex min-h-11 w-full items-center gap-2 rounded-[12px] px-2 text-left hover:bg-surface-3"
                          onClick={() => (setQ(ex), void runAsk(ex))}
                        >
                          <MessageCircleQuestion className="size-5 shrink-0 text-text-3" aria-hidden />
                          {ex}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
          {!lib && <>
            {q.trim() && <p role="status" className="px-2 text-xs text-text-2">{historicalDate && "message" in historicalDate
              ? historicalDate.message
              : `${shown.length} ${shown.length === 1 ? "result" : "results"}`}</p>}
            <div
              id="command-list"
              role="listbox"
              aria-label="Results"
              className="flex max-h-[50dvh] flex-col gap-1 overflow-y-auto"
            >
              {shown.length === 0 && !historicalDate && <p className="t-subhead px-2 py-3 text-text-2">Nothing matches "{q}".</p>}
              {shown.map((i, n) => (
                <button
                  key={i.id}
                  id={`cmd-${i.id}`}
                  role="option"
                  aria-selected={n === at}
                  type="button"
                  onClick={() => go(i)}
                  onPointerMove={() => setAt(n)}
                  className={cn(
                    "press t-body flex min-h-11 w-full items-center justify-between gap-3 rounded-[12px] px-3 text-left",
                    n === at && "bg-surface-3",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2 truncate">

                    {i.label}
                  </span>
                  <span className="t-footnote shrink-0 text-text-3">{i.hint}</span>
                </button>
              ))}
            </div>
          </>}
          <p className="t-footnote hidden text-text-3 md:block">
            Ctrl+K opens this from any page. Arrow keys move, Enter opens.
          </p>
        </div>
      </Sheet>
    </>
  );
}
