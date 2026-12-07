"use client";

import { toast as base } from "sonner";

import { undoLast } from "@/app/(app)/undo-actions";
import { feedback } from "@/lib/feedback";
import { touchIsOn } from "@/lib/touches";

// S3: a thin wrapper around the toast. When the server just recorded an edit or a delete (it leaves a short-lived
// "undo" cookie), a success toast gets an "Undo" button that stays for 8 seconds. Everything else is unchanged.

function pending(): string | null {
  try {
    const m = /(?:^|; )undo=([0-9.]+~[\w-]{43})(?:;|$)/.exec(document.cookie);
    if (!m) return null;
    document.cookie = "undo=; Max-Age=0; Path=/; SameSite=Strict";
    return m[1];
  } catch {
    return null;
  }
}

function success(message: string, data?: Parameters<typeof base.success>[1]) {
  feedback();
  const token = pending();
  const paper = touchIsOn("ticker-tape") ? "ticker-tape" : undefined;
  if (!token) return base.success(message, paper ? { ...data, className: paper } : data);
  return base.success(message, {
    ...data,
    className: paper,
    duration: 8000,
    action: {
      label: "Undo",
      onClick: async () => {
        const r = await undoLast(token);
        if (r.ok) base.success(r.message);
        else base.error(r.message);
      },
    },
  });
}

export const toast = Object.assign((...a: Parameters<typeof base>) => base(...a), base, { success });
