"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/kit";
import type { DriveReason } from "@/lib/motivation";
import { usePrivacy } from "@/lib/motion-pref";

export function WhyIDrive({ reason }: { reason: DriveReason | null }) {
  const privacy = usePrivacy();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready || !reason || privacy) return null;
  return (
    <Card className="flex items-center gap-4 p-3 md:p-4">
      {reason.photo && (
        // The selected picture is served by the Journal's private, local vault endpoint.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/mind/files/${reason.photo}?inline=1`} alt="" loading="lazy" className="size-16 shrink-0 rounded-lg object-cover" />
      )}
      <div>
        <h2 className="t-label text-text-2">Why I drive</h2>
        {reason.text && <p className="t-serif break-words">{reason.text}</p>}
      </div>
    </Card>
  );
}
