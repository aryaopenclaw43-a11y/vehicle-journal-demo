"use server";

import { type Answer, answerQuestion } from "@/server/ask";
import { revalidatePath } from "next/cache";
import { getSettings } from "@/server/journal-data";
import { questionPreferences, saveQuestionPreference } from "@/server/questions/preferences";
import { hasQuestion, libraryOptions, runQuestion } from "@/server/questions/registry";
import type { LibraryArgs } from "@/server/questions/types";

/** U1: read-only. Answers one typed question from existing numbers. */
export async function askQuestion(text: string): Promise<Answer> {
  try {
    return await answerQuestion(String(text ?? ""));
  } catch (e) {
    console.error("[ask]", e);
    return { ok: true, headline: "Could not work that out just now.", lines: ["Try again in a moment."] };
  }
}

/** Part B: one ready-made question. The id and blanks are checked against fixed lists; nothing typed becomes SQL. */
export async function askLibrary(id: string, args: LibraryArgs | null, remember = false) {
  try {
    const answer = await runQuestion(id, { period: args?.period, place: args?.place, tag: args?.tag });
    if (!answer.ok || !remember) return { answer };
    try {
      const prefs = await saveQuestionPreference(id, { recent: true });
      revalidatePath("/");
      return { answer, prefs };
    } catch {
      return { answer, historyFailed: true };
    }
  } catch (e) {
    console.error("[ask-library]", id, e);
    return {
      answer: { ok: true, headline: "Could not work that out just now.", lines: ["Try again in a moment."] } as Answer,
    };
  }
}

/** The list of questions and the choices for their blanks, for the Questions panel. */
export async function loadLibrary() {
  const [options, settings] = await Promise.all([libraryOptions(), getSettings()]);
  return { ...options, prefs: questionPreferences(settings.questions_preferences) };
}

export async function pinQuestion(id: string, pinned: boolean) {
  if (!hasQuestion(id) || typeof pinned !== "boolean") return null;
  const prefs = await saveQuestionPreference(id, { pinned });
  revalidatePath("/");
  return prefs;
}
