"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { ChevronLeft, Eye, EyeOff, House, ListChecks } from "lucide-react";

import { StatusChip } from "@/components/live/status-chip";
import { cn } from "@/lib/cn";
import { useDemo, usePrivacy, writePrivacy } from "@/lib/motion-pref";
import type { QuestionInfo } from "@/server/questions/types";

import { BrowseButton } from "./app-sidebar";
import { CommandBar } from "./command-bar";
import { LiveCapsule } from "./live-capsule";
import { pageInfo } from "./nav";
import { NeonShiftSign } from "./neon-shift-sign";
import { QuickAdd } from "./quick-add";
import { RewindControl } from "./rewind";
import { SendToPhone } from "./send-to-phone";
import { OpenBesideButton } from "./side-by-side";
import { ThemeButton } from "./theme-button";
import { WindowTitleBar } from "./window-title-bar";

/**
 * Sticky translucent bar. Left: menu button on desktop, back chevron with the parent's name on sub-pages.
 * Centre: a compact title that fades in once the page's large title has scrolled away.
 * Right: the car status chip. It never animates on route change.
 */
export function TopBar({
  homeView,
  today,
  rewind,
  ghost = false,
  questions,
  savingPerKm,
  shiftSince,
}: {
  homeView: string;
  today: string;
  rewind?: string;
  ghost?: boolean;
  questions: QuestionInfo[];
  savingPerKm: number | null;
  shiftSince: string | null;
}) {
  const path = usePathname();
  const params = useSearchParams();
  const location = `${path}?${params}`;
  const info = pageInfo(path, params, homeView);
  const [showTitle, setShowTitle] = useState(false);
  const privacy = usePrivacy();
  const demo = useDemo();
  const router = useRouter();
  const view = params.get("view");
  const atHome = path === "/" && (!view || view === "today") && !rewind;
  // Back goes to the previous Journal page when there is one in this tab, otherwise up to the parent page (or Home).
  const steps = useRef(-1);
  // biome-ignore lint/correctness/useExhaustiveDependencies: count every route change
  useEffect(() => {
    steps.current += 1;
  }, [location]);
  const goBack = () => {
    if (steps.current > 0) {
      steps.current -= 2;
      router.back();
    } else router.push(info.parent?.url ?? "/");
  };

  // Watch the page's own large title (the first visible h1 in the content).
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-attach on every route change
  useEffect(() => {
    setShowTitle(false);
    let io: IntersectionObserver | undefined;
    const findTitle = () =>
      [...document.querySelectorAll<HTMLElement>("main h1")].find((e) => !e.classList.contains("sr-only"));
    const attach = () => {
      const h1 = findTitle();
      if (!h1) return false;
      io = new IntersectionObserver(([e]) => setShowTitle(!e.isIntersecting && e.boundingClientRect.top < 0), {
        rootMargin: "-56px 0px 0px 0px",
      });
      io.observe(h1);
      return true;
    };
    // The page streams in behind its loading skeleton, so the title may not exist yet.
    let mo: MutationObserver | undefined;
    if (!attach()) {
      mo = new MutationObserver(() => {
        if (attach()) mo?.disconnect();
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }
    return () => {
      io?.disconnect();
      mo?.disconnect();
    };
  }, [location]);

  return (
    <>
      <WindowTitleBar rewind={rewind} />
      <header
        className="journal-topbar cockpit-glass sticky border-b z-40 grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-none border-x-0 border-t-0 px-3 lg:grid-cols-[1fr_auto_1fr] lg:px-8"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="flex min-h-12 min-w-0 items-center gap-1 max-lg:col-start-1 max-lg:row-start-1">
          <div className="hidden md:block min-[1200px]:hidden">
            <BrowseButton />
          </div>
          <ThemeButton />
          {!atHome && (
            <>
              <button
                type="button"
                onClick={goBack}
                title={steps.current > 0 ? "Previous page" : `Back to ${info.parent?.title ?? "Home"}`}
                className="press t-body inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-[12px] pr-3 pl-1 text-champagne hover:bg-surface-3"
              >
                <ChevronLeft className="size-[22px] shrink-0" strokeWidth={1.75} aria-hidden />
                <span>Back</span>
              </button>
              <Link
                href="/?view=today"
                aria-label="Home"
                title="Home"
                className="press grid size-11 shrink-0 place-items-center rounded-full text-champagne hover:bg-surface-3"
              >
                <House className="size-[20px]" strokeWidth={1.75} aria-hidden />
              </Link>
            </>
          )}
          {path !== "/" || rewind || !atHome ? (
            <span className="t-headline truncate lg:hidden">{info.title}</span>
          ) : null}
        </div>
        <p
          aria-hidden={!showTitle}
          className={cn(
            "t-headline hidden truncate text-center transition-opacity lg:block duration-[180ms]",
            showTitle ? "opacity-100" : "opacity-0",
          )}
        >
          {info.title}
        </p>
        <div className="max-lg:contents lg:flex lg:justify-end lg:gap-1">
          <fieldset
            aria-label="Journal shortcuts"
            className="flex min-w-0 items-center gap-1 max-lg:col-span-2 max-lg:row-start-2 max-lg:justify-between max-lg:border-t max-lg:border-separator max-lg:py-0.5"
          >
            <button
              type="button"
              aria-label="Privacy"
              aria-pressed={privacy}
              onClick={() => writePrivacy(!privacy)}
              className="press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-2 text-sm text-text-2 hover:bg-surface-3"
            >
              {privacy ? <EyeOff className="size-[18px]" aria-hidden /> : <Eye className="size-[18px]" aria-hidden />}
              <span>{privacy ? "Privacy on" : "Privacy off"}</span>
            </button>
            <CommandBar questions={questions} />
            <button
              type="button"
              aria-label="Questions"
              title="Ready-made questions"
              onClick={() => window.dispatchEvent(new Event("open-questions"))}
              className="press hidden size-11 shrink-0 place-items-center rounded-full text-text-2 hover:bg-surface-3 lg:grid"
            >
              <ListChecks className="size-[22px]" strokeWidth={1.75} aria-hidden />
            </button>
            <SendToPhone />
            <OpenBesideButton />
            <RewindControl today={today} day={rewind} ghost={ghost} />
            {!rewind && <QuickAdd today={today} />}
          </fieldset>
          <div className="flex min-w-0 items-center justify-end gap-1 max-lg:col-start-2 max-lg:row-start-1">
            {demo && (
              <span
                role="status"
                className="t-caption rounded-full border border-warn/60 px-2 py-1 font-semibold tracking-wide text-warn"
              >
                DEMO
              </span>
            )}
            {!rewind && (
              <>
                <NeonShiftSign running={shiftSince != null} className="max-sm:hidden" />
                <LiveCapsule savingPerKm={savingPerKm} shiftSince={shiftSince} />
                <StatusChip dotOnly={showTitle} />
              </>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
