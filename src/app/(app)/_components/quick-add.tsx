"use client";

import { useActionState, useEffect, useState } from "react";

import { Lightbulb, NotebookPen, PiggyBank, Play, Plus, Receipt, Route, SlidersHorizontal } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "@/lib/toast";

import { Btn, Sheet } from "@/components/kit";
import { FIELD_BOX } from "@/components/kit/fields";
import { Row } from "@/components/kit/list";

import { addNote } from "../home-actions";
import { addWish } from "../wish-actions";
import { CanIMakeItSheet } from "./can-i-make-it";
import { EarningsSheet, ExpenseSheet } from "../money/_components/entry-sheets";

type Which = "menu" | "earnings" | "expense" | "note" | "reach" | "wish" | null;

function NoteFields({ onDone }: { onDone: () => void }) {
  const [state, action, pending] = useActionState(addNote, null);
  useEffect(() => {
    if (state?.ok) {
      toast.success("Saved");
      onDone();
    }
  }, [state, onDone]);
  return (
    <form action={action} className="flex flex-col gap-4">
      <textarea name="body" rows={4} maxLength={2000} required aria-label="Note" placeholder="What do you want to remember?" className={`${FIELD_BOX} py-3`} />
      {state && !state.ok && (
        <p role="alert" className="t-footnote text-bad">
          {state.message}
        </p>
      )}
      <div className="flex gap-2">
        <Btn className="flex-1" onClick={onDone}>
          Cancel
        </Btn>
        <Btn type="submit" variant="primary" className="flex-1" disabled={pending}>
          Save note
        </Btn>
      </div>
    </form>
  );
}

function WishFields({ onDone }: { onDone: () => void }) {
  const path = usePathname();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={1000} aria-label="Your idea" placeholder="What should the dashboard do, or do differently?" className={`${FIELD_BOX} py-3`} />
      <p className="t-footnote text-text-2">It is saved with this page ({path}) and today&apos;s date in your wish list, and in the vault under Notes.</p>
      {error && <p role="alert" className="t-footnote text-bad">{error}</p>}
      <div className="flex gap-2">
        <Btn className="flex-1" onClick={onDone}>Cancel</Btn>
        <Btn variant="primary" className="flex-1" disabled={busy} onClick={async () => { setBusy(true); const r = await addWish(text, path); setBusy(false); if (r.ok) { toast.success(r.message); onDone(); } else setError(r.message); }}>Save idea</Btn>
      </div>
    </div>
  );
}

/** Item 22: one "+" button in the top bar (phone and desktop). It opens a sheet with Uber earnings, expense and note. */
export function QuickAdd({ today }: { today: string }) {
  const [open, setOpen] = useState<Which>(null);
  const router = useRouter();
  useEffect(() => {
    const f = () => setOpen("wish");
    window.addEventListener("open-wish", f);
    return () => window.removeEventListener("open-wish", f);
  }, []);
  const trigger = (
    <button type="button" aria-label="Quick add" onClick={() => setOpen("menu")} className="press grid size-11 shrink-0 place-items-center rounded-full text-champagne hover:bg-champagne/10">
      <Plus className="size-[22px]" strokeWidth={2} aria-hidden />
    </button>
  );
  return (
    <>
      {trigger}
      <Sheet open={open === "menu"} onOpenChange={(o) => !o && setOpen(null)} title="Quick add">
        <div className="overflow-hidden rounded-[20px] border bg-surface-1">
          <Row icon={Play} tone="good" label="Shift screen" onClick={() => { setOpen(null); router.push("/trips/shift"); }} />
          <Row icon={PiggyBank} tone="info" label="Uber earnings" onClick={() => setOpen("earnings")} />
          <Row icon={Receipt} tone="warn" label="Expense" onClick={() => setOpen("expense")} />
          <Row icon={SlidersHorizontal} tone="accent" label="What if?" onClick={() => { setOpen(null); router.push("/money/playground"); }} />
          <Row icon={Route} tone="info" label="Can I make it?" onClick={() => setOpen("reach")} />
          <Row icon={Lightbulb} tone="accent" label="Jot an idea" onClick={() => setOpen("wish")} />
          <Row icon={NotebookPen} tone="accent" label="Note" onClick={() => setOpen("note")} />
        </div>
      </Sheet>
      <CanIMakeItSheet open={open === "reach"} onOpenChange={(o) => !o && setOpen(null)} />
      <EarningsSheet open={open === "earnings"} onOpenChange={(o) => !o && setOpen(null)} today={today} />
      <ExpenseSheet open={open === "expense"} onOpenChange={(o) => !o && setOpen(null)} today={today} />
      <Sheet open={open === "wish"} onOpenChange={(o) => !o && setOpen(null)} title="Jot an idea">
        {open === "wish" && <WishFields onDone={() => setOpen(null)} />}
      </Sheet>
      <Sheet open={open === "note"} onOpenChange={(o) => !o && setOpen(null)} title="Add a note">
        {open === "note" && <NoteFields onDone={() => setOpen(null)} />}
      </Sheet>
    </>
  );
}

