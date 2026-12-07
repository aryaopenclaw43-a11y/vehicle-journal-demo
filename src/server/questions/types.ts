import type { Answer } from "../ask";

// Part B: the question library. Every question is a fixed object. Nothing typed by the owner ever becomes SQL: a
// blank is chosen from a fixed list (periods, places that already exist, tags) and checked again on the server.

export type Blank = "period" | "place" | "tag";

export type Category = "driving" | "uber" | "charging" | "money" | "battery" | "winter" | "service" | "places";

export const CATEGORIES: { id: Category; title: string }[] = [
  { id: "driving", title: "Driving" },
  { id: "uber", title: "Uber and earnings" },
  { id: "charging", title: "Charging and energy" },
  { id: "money", title: "Money and loan" },
  { id: "battery", title: "Battery and range" },
  { id: "winter", title: "Winter and weather" },
  { id: "service", title: "Service and the car" },
  { id: "places", title: "Places, trips and records" },
];

/** A day range, inclusive, in Demo region dates. `phrase` reads inside a sentence ("km driven this week"). */
export type Range = { from: string; to: string; label: string; phrase: string; all: boolean; prev: Range | null };

export type TagKey = "uber" | "family" | "personal" | "none";

/** What a question receives: the resolved blanks, already validated. */
export type Ctx = { range: Range; place: string | null; tag: TagKey; now: string };

export type Question = {
  id: string;
  category: Category;
  /** With `{period}`, `{place}` or `{tag}` where the blank goes. */
  text: string;
  keywords: string;
  blank?: Blank;
  /** Extra period for the two catalog questions that combine it with a place or tag. */
  withPeriod?: boolean;
  /** Period the blank starts at; one tap always gives an answer. */
  defaultPeriod?: string;
  answer: (c: Ctx) => Promise<Answer>;
};

/** What the browser needs to list a question. */
export type QuestionInfo = {
  id: string;
  category: Category;
  text: string;
  keywords: string;
  blank?: Blank;
  withPeriod?: boolean;
  defaultPeriod: string;
};

export type LibraryArgs = { period?: string; place?: string; tag?: string };

export function questionLabel(text: string) {
  return text.replace(/\{(?:period|place|tag)\}/g, "…");
}

export function findQuestions(questions: QuestionInfo[], filter: string) {
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  return words.length
    ? questions.filter((q) => words.every((word) => `${q.text} ${q.keywords}`.toLowerCase().includes(word)))
    : [];
}
