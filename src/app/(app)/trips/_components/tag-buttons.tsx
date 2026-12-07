"use client";

import { useOptimistic, useState, useTransition } from "react";

import { Segmented } from "@/components/kit";

import { setSessionTag } from "../actions";

type Tag = "uber" | "family" | "personal";
const OPTIONS: { value: Tag; label: string }[] = [
  { value: "uber", label: "Uber" },
  { value: "family", label: "Family" },
  { value: "personal", label: "Personal" },
];
// Tag colours: Uber = mist, Family = lilac, Personal = stone.
const COLOR: Record<string, string> = { uber: "var(--info)", family: "var(--family)", personal: "var(--text-2)" };

/** One tap to tag a whole session. Shows the new tag right away (in its tag colour) and saves in the background. */
export function TagButtons({ sessionId, current, auto, implied, label }: { sessionId: number; current: Tag | "mixed" | null; auto: boolean; implied: boolean; label: string }) {
  const [pending, start] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(current);
  const [error, setError] = useState<string | null>(null);

  const pick = (tag: Tag | "clear") =>
    start(async () => {
      setError(null);
      setOptimistic(tag === "clear" ? null : tag);
      const r = await setSessionTag(sessionId, tag);
      if (!r.ok) setError(r.message);
    });

  const value = optimistic && optimistic !== "mixed" && !(implied && optimistic === "personal") ? optimistic : "";
  const note =
    optimistic === "mixed"
      ? "Mixed tags. Tap one to set the whole session."
      : implied
        ? "Personal by default (before Uber)"
        : auto && optimistic === current
          ? "Tagged automatically"
          : "";

  return (
    <div className="flex flex-col gap-0.5 md:items-end" aria-busy={pending}>
      <Segmented
        label={`Tag ${label}`}
        value={value as Tag}
        onChange={(v) => pick(v)}
        options={OPTIONS}
        tint={(v) => COLOR[v]}
        className="w-full md:w-64"
      />
      {(Boolean(note) || Boolean(error) || (optimistic && optimistic !== "mixed" && !implied && !(auto && optimistic === current))) && (
        <p className="t-caption flex items-center gap-3 text-text-3">
          {note}
          {optimistic && optimistic !== "mixed" && !implied && !(auto && optimistic === current) && (
            <button type="button" onClick={() => pick("clear")} className="press -my-2 min-h-11 min-w-11 px-2 text-champagne">
              Clear
            </button>
          )}
          {error && <span className="text-warn">{error}</span>}
        </p>
      )}
    </div>
  );
}
