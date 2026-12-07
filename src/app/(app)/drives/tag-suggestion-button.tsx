"use client";

import { useTransition } from "react";

import { useRouter } from "next/navigation";

import { Btn } from "@/components/kit";
import { toast } from "@/lib/toast";

import { acceptTagSuggestion } from "./actions";

export function AcceptTag({ driveId, tag, label }: { driveId: number; tag: string; label: string }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  return (
    <Btn variant="primary" disabled={pending} aria-label={`Tag this drive as ${label}`} onClick={() => run(async () => {
      const result = await acceptTagSuggestion(driveId, tag);
      if (result.ok) toast.success(result.message); else toast.error(result.message);
      router.refresh();
    })}>Tag as {label}</Btn>
  );
}
