"use client";

import { type ReactNode, useEffect, useRef, useState, useTransition } from "react";

import Link from "next/link";

import { ChevronLeft, ChevronRight, X } from "lucide-react";

import { motionAllowed, useDiscreet } from "@/lib/motion-pref";
import { toast } from "@/lib/toast";
import type { MonthRecap, RecapPhoto } from "@/server/recap";

import { saveRecapNote } from "./actions";

/** Counts up to its number over about a second (straight to it with Background motion off). */
function CountUp({ to, decimals = 0, prefix = "", suffix = "" }: { to: number; decimals?: number; prefix?: string; suffix?: string }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!motionAllowed()) return setV(to);
    const t0 = performance.now();
    let id = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 1000);
      setV(to * (1 - (1 - k) ** 3));
      if (k < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [to]);
  return (
    <span className="figure">
      {prefix}
      {v.toLocaleString("en-CA", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </span>
  );
}

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

/**
 * G2 (5): the month as a story of 6 to 8 cards. Swipe, use the arrow buttons or the arrow keys. A card is left out when there
 * is nothing to say (no Uber, no charging at home). Saved to the Digital mind as a note on request.
 */
export function RecapFilm({ r, photos }: { r: MonthRecap; photos: RecapPhoto[] }) {
  const discreet = useDiscreet();
  const cards: { key: string; title: string; body: ReactNode; foot?: ReactNode }[] = [
    { key: "km", title: `Your ${r.label}`, body: <p className="t-display"><CountUp to={r.km} suffix=" km" /></p>, foot: `${r.drives} ${r.drives === 1 ? "drive" : "drives"}` },
  ];
  if (r.best) cards.push({ key: "best", title: "Most efficient day", body: <p className="t-display"><CountUp to={r.best.whKm} suffix=" Wh/km" /></p>, foot: day(r.best.day) });
  if (r.worst) cards.push({ key: "worst", title: "Hardest day on the battery", body: <p className="t-display"><CountUp to={r.worst.whKm} suffix=" Wh/km" /></p>, foot: day(r.worst.day) });
  if (r.homeNights > 0) cards.push({ key: "home", title: "Nights charged at home", body: <p className="t-display"><CountUp to={r.homeNights} /></p> });
  if (r.uber > 0) cards.push({ key: "uber", title: "Uber earned", body: <p className="t-display"><CountUp to={r.uber} prefix="$" /></p> });
  if (r.gasSaved > 0) cards.push({ key: "gas", title: "Gas saved", body: <p className="t-display"><CountUp to={r.gasSaved} prefix="$" /></p>, foot: "against the gas car" });
  if (r.coldest) cards.push({ key: "cold", title: "Coldest drive", body: <p className="t-display"><CountUp to={r.coldest.temp} suffix=" °C" /></p>, foot: day(r.coldest.day) });
  if (r.longest)
    cards.push({
      key: "long",
      title: "Longest trip",
      body: <p className="t-display"><CountUp to={r.longest.km} decimals={1} suffix=" km" /></p>,
      foot: (
        <Link href={`/?drive=${r.longest.driveId}`} className="text-champagne underline-offset-4 hover:underline">
          {day(r.longest.day)} · see it on the map
        </Link>
      ),
    });
  if (!discreet) for (const photo of photos) {
    cards.push({
      key: photo.filename,
      title: "From your drive album",
      // biome-ignore lint/performance/noImgElement: private file served by the Journal photo route
      body: <img src={`/api/photos/drive/${photo.filename}`} alt="Attachment from this month’s drive album" className="max-h-[48dvh] max-w-full rounded-xl object-contain" />,
      foot: <Link className="inline-flex min-h-11 items-center text-champagne" href={`/drives/${photo.driveId}`}>{day(photo.day)} · Open drive</Link>,
    });
  }
  const [index, setI] = useState(0);
  const i = Math.min(index, cards.length - 1);
  const [pending, save] = useTransition();
  const x0 = useRef<number | null>(null);
  const go = (n: number) => setI(Math.max(0, Math.min(cards.length - 1, n)));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(i + 1);
      if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const c = cards[i];

  return (
    <div
      role="dialog"
      aria-label={`Your ${r.label}`}
      className="recap cut-in fixed inset-0 z-[60] grid grid-rows-[auto_1fr_auto] bg-bg/70 p-5 backdrop-blur-xl"
      onTouchStart={(e) => (x0.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const d = e.changedTouches[0].clientX - (x0.current ?? e.changedTouches[0].clientX);
        x0.current = null;
        if (Math.abs(d) > 40) go(i + (d < 0 ? 1 : -1));
      }}
    >
      <div className="flex items-center gap-1.5">
        {cards.map((x, n) => (
          <span key={x.key} className={`h-1 flex-1 rounded-full ${n <= i ? "bg-champagne" : "bg-surface-3"}`} aria-hidden="true" />
        ))}
        <Link href="/" aria-label="Close the recap" className="press -mr-2 ml-2 grid size-11 place-items-center rounded-full hover:bg-surface-3">
          <X className="size-6" aria-hidden />
        </Link>
      </div>
      <div key={c.key} className="recap-card mx-auto grid max-w-2xl content-center justify-items-center gap-3 text-center" aria-live="polite">
        <p className="t-title-2 text-text-2">{c.title}</p>
        {c.body}
        {c.foot && <p className="t-serif text-text-2">{c.foot}</p>}
      </div>
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-2">
        <button type="button" aria-label="Previous card" disabled={i === 0} onClick={() => go(i - 1)} className="press grid size-11 place-items-center rounded-full border disabled:opacity-30">
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            save(async () => {
              const res = await saveRecapNote(r.month);
              if (res.ok) toast.success(res.message);
              else toast.error(res.message);
            })
          }
          className="press min-h-11 rounded-full border px-4 text-sm"
        >
          Save to Digital mind
        </button>
        <button type="button" aria-label="Next card" disabled={i === cards.length - 1} onClick={() => go(i + 1)} className="press grid size-11 place-items-center rounded-full border disabled:opacity-30">
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
