"use client";

import { useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Star } from "lucide-react";

import { Btn, Card, InfoButton, TextField } from "@/components/kit";
import { useDiscreet } from "@/lib/motion-pref";
import { toast } from "@/lib/toast";
import type { ChargerNote } from "@/server/ownership";

import { addChargerNote, deleteChargerNote } from "../../car/ownership-actions";

/** A star rating and a note per charging place, kept on this PC. Place names hide in privacy mode. */
export function ChargerNotes({ notes, places }: { notes: ChargerNote[]; places: string[] }) {
  const privacy = useDiscreet();
  const router = useRouter();
  const [pending, run] = useTransition();
  const [place, setPlace] = useState("");
  const [stars, setStars] = useState(0);
  const [note, setNote] = useState("");
  if (privacy) return null;
  const done = (r: { ok: boolean; message: string }) => {
    if (r.ok) {
      toast.success(r.message);
      router.refresh();
    } else toast.error(r.message);
  };
  return (
    <Card title="Charger notes" info={<InfoButton title="Charger notes"><p>Rate a place you charge and jot what to remember, like &quot;stall 3 is slow&quot;. These stay on this PC and are never sent anywhere.</p></InfoButton>}>
      <div className="grid gap-3">
        <TextField label="Place" list="charger-places" value={place} onChange={(e) => setPlace(e.target.value)} maxLength={120} />
        <datalist id="charger-places">
          {places.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        <fieldset className="flex gap-1"><legend className="sr-only">Stars</legend>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-pressed={stars === n} aria-label={`${n} ${n === 1 ? "star" : "stars"}`} onClick={() => setStars(stars === n ? 0 : n)} className="press grid size-11 place-items-center rounded-full">
              <Star className={`size-6 ${n <= stars ? "fill-champagne text-champagne" : "text-text-3"}`} aria-hidden />
            </button>
          ))}
        </fieldset>
        <TextField label="Note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        <Btn variant="primary" disabled={pending} onClick={() => run(async () => { const r = await addChargerNote(place, stars, note); done(r); if (r.ok) { setPlace(""); setStars(0); setNote(""); } })}>
          Save note
        </Btn>
      </div>
      {notes.length > 0 && (
        <ul className="t-subhead mt-4 grid gap-2 border-t border-separator pt-3">
          {notes.map((n) => (
            <li key={n.id} className="flex items-start justify-between gap-2">
              <span>
                <span className="font-medium">{n.place}</span>
                {n.stars ? ` · ${"★".repeat(n.stars)}${"☆".repeat(5 - n.stars)}` : ""}
                {n.note ? <span className="block text-text-2">{n.note}</span> : null}
              </span>
              <button type="button" aria-label={`Remove note for ${n.place}`} disabled={pending} onClick={() => run(async () => done(await deleteChargerNote(n.id)))} className="press min-h-11 shrink-0 px-2 text-text-3">
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
