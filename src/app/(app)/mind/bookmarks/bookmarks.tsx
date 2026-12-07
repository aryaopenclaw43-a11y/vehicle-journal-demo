"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import { PlainDateField } from "@/components/kit/plain-date-field";
import { useDiscreet } from "@/lib/motion-pref";
import { saveBookmark, removeBookmark } from "./actions";

const input = "min-h-11 w-full min-w-0 rounded-xl border bg-surface-1 px-3";
const control = "press inline-flex min-h-11 items-center rounded-xl border px-3 hover:bg-surface-2";
type Mark = { id: number; day: string; seconds: number; when: string; note: string };

function Remove({ id }: { id: number }) {
  const [message, act, pending] = useActionState(removeBookmark, "");
  return <form action={act}>
    <input type="hidden" name="id" value={id} />
    <button type="submit" className={control} disabled={pending}>Remove</button>
    {message && <p role="status">{message}</p>}
  </form>;
}

export function Bookmarks({ marks, day, time, today, unavailable }: { marks: Mark[]; day: string; time: string; today: string; unavailable: boolean }) {
  const discreet = useDiscreet();
  const [message, act, pending] = useActionState(saveBookmark, "");
  if (discreet) return <p className="text-text-2">Bookmarks are hidden in Privacy and Demo.</p>;
  if (unavailable) return <p role="alert">Bookmarks are unavailable. Try again later.</p>;
  return <div data-private className="grid min-w-0 gap-4">
    <form action={act} className="grid min-w-0 gap-3 rounded-2xl border bg-surface-1 p-4">
      <div className="grid gap-2 sm:grid-cols-2">
        <PlainDateField label="Date" name="day" today={today} defaultValue={day} required className={input} />
        <label className="grid min-w-0 gap-1">Time (Demo region)<input className={input} type="time" name="time" defaultValue={time} step={1} required /></label>
      </div>
      <label className="grid gap-1">Note<input className={input} name="note" maxLength={200} required placeholder="New winter tires" /></label>
      <div><button type="submit" className={control} disabled={pending}>Save bookmark</button></div>
      {message && <p role="status">{message}</p>}
    </form>
    {!marks.length ? <p className="text-text-2">No bookmarks yet.</p> : <ul className="grid gap-2">{marks.map((mark) => (
      <li key={mark.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border bg-surface-1 p-3">
        <Link className="flex min-h-11 min-w-0 flex-1 items-center gap-2 hover:underline" href={`/?view=map&day=${mark.day}&t=${mark.seconds}`}>
          <Bookmark className="size-4 shrink-0 text-champagne" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">{mark.note}<span className="block text-sm text-text-2">{mark.when}</span></span>
        </Link>
        <Remove id={mark.id} />
      </li>
    ))}</ul>}
  </div>;
}
