"use client";

import { Radio } from "lucide-react";

import { Card } from "@/components/kit/card";
import { IconTile } from "@/components/kit/list";
import { useLive } from "@/components/live/live-provider";
import { ago, stateLabel } from "@/lib/car";

/** Proof the live link to TeslaMate is working: connection, how many values it is sending, and when the last one came. */
export function LiveFeedCard() {
  const { snap, mode } = useLive();
  const keys = snap ? Object.keys(snap.values).length : 0;
  const ok = !!snap?.connected && mode !== "offline";
  return (
    <Card>
      <div className="flex items-center gap-3">
        <IconTile icon={Radio} tone={ok ? "good" : "warn"} />
        <div className="min-w-0">
          <p className="t-headline">{ok ? "Live link to TeslaMate is on" : mode === "connecting" ? "Connecting to TeslaMate" : "No live link to TeslaMate"}</p>
          <p className="t-footnote text-text-2">
            {snap ? `${keys} live values from the car · car is ${stateLabel(snap.values.state?.value).toLowerCase()} · last message ${ago(snap.lastMessageAt)}` : "Waiting for the first message"}
          </p>
        </div>
      </div>
    </Card>
  );
}
