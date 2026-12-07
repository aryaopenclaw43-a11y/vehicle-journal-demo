"use client";

import { useEffect, useTransition } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { Btn, Card, EmptyState, Segmented } from "@/components/kit";
import { toast } from "@/lib/toast";
import type { WhatsNewEntry } from "@/lib/whats-new";
import type { Wish } from "@/server/wishes";

import { deleteWish, markWhatsNewSeen, setWishStatus } from "../../wish-actions";

/** What's new: a short page per work order, each item linking to where it lives. Opening it clears the sidebar dot. */
export function WhatsNewList({ entries }: { entries: WhatsNewEntry[] }) {
  useEffect(() => {
    if (document.cookie.split("; ").includes("demo=1")) return;
    void markWhatsNewSeen().catch((error) => console.error("Could not mark Whats New as read", error));
  }, []);
  return (
    <div className="grid gap-4">
      {entries.map((e) => (
        <Card key={e.id} title={e.title} subtitle={e.date}>
          <ul className="grid gap-2 t-subhead">
            {e.items.map((i) => (
              <li key={i.text} className="flex items-center justify-between gap-3">
                <span>{i.text}</span>
                <Link href={i.href} className="press inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-2 text-champagne">Open</Link>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}

const OPTIONS = [
  { value: "open", label: "Open" },
  { value: "work_order", label: "In a work order" },
  { value: "done", label: "Done" },
];

/** The wish list, with each wish markable as in a work order or done. Backed by the vault note Notes/Wishes. */
export function WishList({ wishes }: { wishes: Wish[] }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  if (!wishes.length) return <EmptyState>No wishes yet. Use &quot;Jot an idea&quot; in the + menu at the top of any page.</EmptyState>;
  return (
    <div className="grid gap-3">
      {wishes.map((w) => (
        <Card key={w.id}>
          <p className="t-body whitespace-pre-wrap break-words">{w.body}</p>
          <p className="t-footnote mt-1 text-text-2">{w.created}{w.page ? ` · from ${w.page}` : ""}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Segmented label="Status" value={w.status} onChange={(v) => run(async () => { const r = await setWishStatus(w.id, v); if (r.ok) router.refresh(); else toast.error(r.message); })} options={OPTIONS} className="max-w-sm" />
            <Btn variant="destructive" disabled={pending} onClick={() => { if (confirm("Remove this wish?")) run(async () => { const r = await deleteWish(w.id); if (r.ok) router.refresh(); else toast.error(r.message); }); }}>Remove</Btn>
          </div>
        </Card>
      ))}
    </div>
  );
}
