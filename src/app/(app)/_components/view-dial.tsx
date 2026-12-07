"use client";

import { useEffect, useRef, useState } from "react";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { ChevronDown, Star } from "lucide-react";

import { Sheet } from "@/components/kit";
import { cn } from "@/lib/cn";
import { threeAllowed } from "@/lib/three-pref";
import { useHiddenViews } from "@/lib/touches";

import { VIEWS, type ViewName } from "../_views/registry";

const FAV_KEY = "journal.viewFavourites";
const DEFAULT_FAVS: ViewName[] = ["cabin", "garage", "anatomy"];
const readFavs = (): ViewName[] => {
  try {
    const v = JSON.parse(window.localStorage.getItem(FAV_KEY) ?? "null");
    if (Array.isArray(v)) return v.filter((x): x is ViewName => VIEWS.some((d) => d.name === x)).slice(0, 4);
  } catch { /* The view menu still works without browser storage. */ }
  return DEFAULT_FAVS;
};

/**
 * The View Dial: one button in the Home header showing the current view, opening a panel with a card for each view. Arrow keys
 * move, Enter chooses, Esc closes. The address is /?view=<name>, so every view can be linked. Esc inside a view goes back to the
 * default (the existing Map or Board).
 */
export function ViewDial({ defaultView }: { defaultView: ViewName }) {
  const path = usePathname();
  const router = useRouter();
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState<ViewName[]>([]);
  const trigger = useRef<HTMLButtonElement>(null);
  const cards = useRef(new Map<ViewName, HTMLButtonElement>());
  // A small "3D" mark on the views that have a 3D version, but only where 3D can actually run (checked in the browser, so the first paint matches the server).
  const [three, setThree] = useState(false);
  // Up to four favourite views (a star in the panel), kept only in this browser; they show as a quick row of icons beside the button.
  const [favs, setFavs] = useState<ViewName[]>(DEFAULT_FAVS);
  useEffect(() => {
    setThree(threeAllowed());
    setFavs(readFavs());
  }, []);
  const toggleFav = (name: ViewName) => {
    setFavs((f) => {
      const next = f.includes(name) ? f.filter((x) => x !== name) : [...f, name].slice(-4);
      try {
        window.localStorage.setItem(FAV_KEY, JSON.stringify(next));
      } catch { /* The view menu still works without browser storage. */ }
      return next;
    });
  };
  const hiddenViews = useHiddenViews();
  const cur = (VIEWS.find((v) => v.name === sp.get("view"))?.name ?? defaultView) as ViewName;
  const curDef = VIEWS.find((v) => v.name === cur) ?? VIEWS[0];
  // Simple mode can hide the optional views; the one you are in always stays.
  const visible = VIEWS.filter((v) => !hiddenViews.includes(v.name) || v.name === cur);
  const shown = [...visible.filter((v) => first.includes(v.name)), ...visible.filter((v) => !first.includes(v.name))];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !open && cur !== defaultView && path === "/" && !(e.target as HTMLElement | null)?.closest("input, textarea, [role=dialog]")) router.push(`/?view=${defaultView}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, cur, defaultView, path, router]);

  if (path !== "/") return null;
  const choose = (name: ViewName) => {
    setOpen(false);
    const go = () => router.push(`/?view=${name}`);
    // A soft cross-dissolve where the browser supports it; a plain cut with motion off or reduced.
    const still = document.querySelector("[data-motion=off]") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as Document & { startViewTransition?: (cb: () => Promise<void>) => unknown };
    if (!still && doc.startViewTransition) doc.startViewTransition(() => { go(); return new Promise<void>((r) => window.setTimeout(r, 450)); });
    else go();
  };
  const Icon = curDef.icon;
  return (
    <>
      <fieldset className="min-w-0 hidden shrink-0 items-center gap-1 lg:inline-flex" aria-label="Favourite views">
        {favs.filter((n) => n !== cur && !hiddenViews.includes(n)).map((n, i) => {
          const d = VIEWS.find((v) => v.name === n);
          if (!d) return null;
          return (
            <button key={n} type="button" onClick={() => choose(n)} aria-label={`Go to ${d.label}`} title={d.label} className={cn("press grid size-11 place-items-center rounded-xl border bg-surface-1 text-text-2", i > 1 && "max-sm:hidden")}>
              <d.icon className="size-[18px]" aria-hidden />
            </button>
          );
        })}
      </fieldset>
      <button ref={trigger} type="button" onClick={() => { setFirst(favs); setOpen(true); }} aria-haspopup="dialog" aria-label={`View: ${curDef.label}. Change view`} className="press inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-xl border bg-surface-1 px-2.5 text-sm font-semibold lg:px-3">
        <Icon className="size-[18px] shrink-0" aria-hidden />
        <span className="truncate">{curDef.label}</span>
        <ChevronDown className="size-4 shrink-0 text-text-3" aria-hidden />
      </button>
      <Sheet open={open} onOpenChange={setOpen} title="Choose a view" className="md:w-[560px]" onCloseAutoFocus={(event) => {
        event.preventDefault();
        trigger.current?.focus();
      }}>
        <div className="mb-2 flex items-center justify-end gap-2">
          {shown.some((v) => first.includes(v.name)) ? <p className="t-footnote mr-auto text-text-2">Favourites appear first when you open the dial.</p> : null}
          <button type="button" onClick={() => setOpen(false)} className="press min-h-11 rounded-full border px-3 text-sm">Close</button>
        </div>
        <ul aria-label="Views" className="grid grid-cols-2 gap-3">
          {shown.map((v, i) => (
            <li key={v.name} className="relative">
            <button
              type="button"
              ref={(node) => {
                if (node) cards.current.set(v.name, node);
                else cards.current.delete(v.name);
              }}
              aria-current={v.name === cur ? "page" : undefined}
              onClick={() => choose(v.name)}
              onKeyDown={(event) => {
                const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
                if (step === 0) return;
                event.preventDefault();
                cards.current.get(shown[(i + step + shown.length) % shown.length].name)?.focus();
              }}
              className={cn("press grid w-full overflow-hidden rounded-[18px] border bg-surface-1 text-left", v.name === cur && "border-champagne/60")}
            >
              <span className="relative block aspect-[16/9] bg-surface-2">
                {v.thumb ? (
                  // biome-ignore lint/performance/noImgElement: a small local thumbnail
                  <img src={v.thumb} alt="" loading="lazy" className="size-full object-cover" />
                ) : (
                  <span className="grid size-full place-items-center text-text-3"><v.icon className="size-9" aria-hidden /></span>
                )}
              </span>
              <span className="p-3">
                <span className="t-headline block">
                  {v.label}
                  {three && (v.name === "garage" || v.name === "anatomy" || v.name === "cabin") ? <span className="ml-2 rounded-full border px-1.5 py-0.5 align-middle text-[10px] font-semibold text-champagne" title="Has a 3D version that can run here">3D</span> : null}
                </span>
                <span className="t-footnote block text-text-2">{v.line}</span>
              </span>
            </button>
            <button type="button" onClick={() => toggleFav(v.name)} aria-pressed={favs.includes(v.name)} aria-label={`${favs.includes(v.name) ? "Remove" : "Add"} ${v.label} ${favs.includes(v.name) ? "from" : "to"} favourites`} className="press absolute right-1 top-1 grid size-11 place-items-center rounded-full bg-black/55 text-white">
              <Star className={cn("size-4", favs.includes(v.name) && "fill-champagne text-champagne")} aria-hidden />
            </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}
