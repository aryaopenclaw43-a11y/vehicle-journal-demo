import "server-only";

import type { Answer } from "../ask";
import { getPlacesVisited } from "../drive-data";
import { BATTERY } from "./battery";
import { CHARGING } from "./charging";
import { buildCtx, periodOptions } from "./ctx";
import { DRIVING } from "./driving";
import { MONEY } from "./money";
import { PLACES } from "./places";
import { questionPreferences } from "./preferences";
import { SERVICE } from "./service";
import { UBER } from "./uber";
import type { LibraryArgs, Question, QuestionInfo } from "./types";
import { WINTER } from "./winter";

// The whole library. Each category lives in its own file and exports its questions; this file only joins them.
export const QUESTIONS: Question[] = [
  ...DRIVING,
  ...UBER,
  ...CHARGING,
  ...MONEY,
  ...BATTERY,
  ...WINTER,
  ...SERVICE,
  ...PLACES,
];

const byId = new Map(QUESTIONS.map((q) => [q.id, q]));
export const hasQuestion = (id: string) => byId.has(id);

export const questionInfo = (): QuestionInfo[] =>
  QUESTIONS.map((q) => ({
    id: q.id,
    category: q.category,
    text: q.text,
    keywords: q.keywords,
    blank: q.blank,
    withPeriod: q.withPeriod,
    defaultPeriod: q.defaultPeriod ?? "this_month",
  }));

export function homeQuestions(settingsValue: unknown) {
  const { recent, pinned } = questionPreferences(settingsValue);
  const byId = new Map(questionInfo().map((q) => [q.id, q]));
  return [...new Set([...pinned, ...recent])]
    .flatMap((id) => {
      const q = byId.get(id);
      return q ? [q] : [];
    })
    .slice(0, 3);
}

/** Names of places the car has stopped at, most visited first. A place blank can only be one of these. */
export async function placeNames(): Promise<string[]> {
  return (await getPlacesVisited()).map((p) => p.place).filter((p) => p !== "Unknown place");
}

export async function libraryOptions() {
  const places = await placeNames().catch(() => []);
  return { periods: periodOptions(), places };
}

export async function runQuestion(id: string, args: LibraryArgs): Promise<Answer> {
  const q = byId.get(id);
  if (!q) return { ok: false, examples: [] };
  const places = q.blank === "place" ? await placeNames() : [];
  const ctx=buildCtx(args, q.defaultPeriod ?? "this_month", places);
  const answer=await q.answer(ctx);
  if(!answer.ok || answer.notRecorded || answer.mapHref) return answer;
  const href=answer.href ?? "";
  const item=/^\/(drives|charging)\/(\d+)$/.exec(href);
  const date=/\b20\d{2}-\d{2}-\d{2}\b/.exec(answer.lines[0] ?? "")?.[0];
  const query=new URLSearchParams({view:"map"});
  if(ctx.place) query.set("place",ctx.place);
  else if(item) query.set(item[1]==="drives"?"drive":"charge",item[2]);
  else if(ctx.range.from===ctx.range.to) query.set("day",ctx.range.from);
  else if(date) query.set("day",date);
  else if(id!=="car-where") return answer;
  return {...answer,mapHref:`/?${query}`};
}
