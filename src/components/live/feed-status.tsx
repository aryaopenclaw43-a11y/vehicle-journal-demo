"use client";

import { Clock } from "lucide-react";

import { useLive } from "./live-provider";

// U4: one source of truth for "is the data live?". The top-bar chip, the sidebar chip and the banner all read it,
// so they always agree. It uses only the feed mode from useLive() and the time of the last message.

const CLOCK = new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
const DAY_CLOCK = new Intl.DateTimeFormat("en-CA", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "UTC" });

export type Feed =
  | { kind: "connecting"; chip: string }
  | { kind: "live"; chip: string }
  | { kind: "saved"; chip: string; why: "feed" | "car"; text: string; reason: string };

export function useFeed(): Feed {
  const { snap, mode } = useLive();
  if (mode === "connecting" || (!snap && mode !== "offline")) return { kind: "connecting", chip: "Connecting" };
  const v = (k: string) => snap?.values[k]?.value;
  const state = v("state");
  const feedDown = mode === "offline" || (snap != null && !snap.connected);
  const quiet = state === "asleep" || state === "offline" || state === "suspended";
  if (!feedDown && !quiet) return { kind: "live", chip: "Live" };

  const iso = feedDown ? (snap?.lastMessageAt ?? null) : (v("since") ?? snap?.lastMessageAt ?? null);
  const t = iso ? new Date(iso) : null;
  const valid = t != null && Number.isFinite(t.getTime());
  const sameDay = valid && Date.now() - (t as Date).getTime() < 20 * 3_600_000;
  const when = valid ? (sameDay ? CLOCK : DAY_CLOCK).format(t as Date).replace(" a.m.", " a.m.").replace(" p.m.", " p.m.") : null;
  return {
    kind: "saved",
    chip: "Saved data",
    why: feedDown ? "feed" : "car",
    text: when ? `Showing saved data from ${when}` : "Showing saved data",
    reason: feedDown ? "The live connection is down. It reconnects by itself." : state === "offline" ? "The car is out of reach, so there is nothing newer to show." : "The car is asleep, so there is nothing newer to show.",
  };
}

/** A calm line under the top bar, only while the data is not live. */
export function OfflineBanner() {
  const feed = useFeed();
  if (feed.kind !== "saved") return null;
  return (
    <div role="status" className="offline-banner mx-auto hidden w-full max-w-[1120px] items-start gap-2 px-4 pt-3 md:flex md:px-8">
      <p className={`t-footnote flex items-start gap-2 rounded-[14px] px-3 py-2 ${feed.why === "feed" ? "bg-warn/14 text-foreground" : "bg-surface-2 text-text-2"}`}>
        <Clock aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
        <span>
          {feed.text}{feed.text.endsWith(".") ? "" : "."} {feed.reason}
        </span>
      </p>
    </div>
  );
}
