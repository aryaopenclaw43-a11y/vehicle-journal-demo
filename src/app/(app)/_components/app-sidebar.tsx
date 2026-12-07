"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, Check, ChevronDown, CircleGauge, GripVertical, Menu, PlaySquare, Pin, PinOff, Search, Settings, X } from "lucide-react";
import { type MouseEvent, useEffect, useRef, useState } from "react";

import { Sheet } from "@/components/kit";
import { StatusChip } from "@/components/live/status-chip";
import { cn } from "@/lib/cn";
import { useHiddenViews } from "@/lib/touches";
import { useWorld, WORLDS } from "@/lib/worlds";

import { VIEWS } from "../_views/registry";
import { BreathingMark } from "./breathing-mark";
import {
  branches, currentDestination, defaultPins, type Destination, destinations, destinationsById,
  matchesDestination, settingsDestination, themeDestination, todayDestination, TodayIcon,
} from "./destinations";

const BROWSE = "journal-browse";
const PIN_KEY = "journal.directoryPins";
const THEME_SWATCHES = new Map(WORLDS.map((item) => [themeDestination(item.label, item.id).id, item]));
const FAV_KEY = "journal.viewFavourites";

function focusPage() {
  const target = document.getElementById(location.hash.slice(1));
  const heading = target?.matches("main [data-destination-heading]") ? target
    : document.querySelector<HTMLElement>("main h1:not(.sr-only)")
      ?? document.querySelector<HTMLElement>("main [data-workspace-panel] h2")
      ?? document.querySelector<HTMLElement>("main h1");
  if (!heading || document.querySelector("[role=dialog]")) return false;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  return true;
}

export function BrowseButton({ compact = false }: { compact?: boolean }) {
  return <button type="button" aria-haspopup="dialog" onClick={(event) =>
    window.dispatchEvent(new CustomEvent(BROWSE, { detail: event.currentTarget }))}
    className={compact
      ? "press flex min-h-14 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-text-2"
      : "press inline-flex min-h-11 items-center gap-2 rounded-xl px-2 hover:bg-surface-2 min-[1200px]:hidden"}>
    <Menu className={compact ? "size-[22px]" : "size-5"} aria-hidden />
    <span className={compact ? "t-caption" : "text-sm"}>Browse</span>
  </button>;
}

export function AppSidebar({ untagged, alerts, newStuff, homeView }: {
  untagged: number; alerts: number; newStuff: boolean; homeView: string;
}) {
  const path = usePathname();
  const params = useSearchParams();
  const current = currentDestination(path, params, homeView);
  const hidden = useHiddenViews();
  const world = useWorld();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<Set<string>>(new Set());
  const [pins, setPins] = useState(defaultPins);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState("");
  const opener = useRef<HTMLElement | null>(null);
  const leaving = useRef(false);
  const draggedPin = useRef<string | null>(null);
  const pending = useRef<{ path: string; search: string } | null>(null);
  const search = params.toString();

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(PIN_KEY) ?? "null");
      if (Array.isArray(saved)) {
        setPins([...new Set(saved.filter((id): id is string => typeof id === "string" && destinationsById.has(id)))]);
        return;
      }
      const legacy: unknown = JSON.parse(localStorage.getItem(FAV_KEY) ?? "null");
      if (Array.isArray(legacy)) {
        setPins([...new Set(legacy.flatMap((id) => typeof id === "string" && destinationsById.has(`/?view=${id}`) ? [`/?view=${id}`] : []))]);
      }
    } catch { /* Keep the default pins when browser preferences cannot be loaded. */ }
  }, []);

  useEffect(() => {
    const show = (event: Event) => {
      leaving.current = false;
      setQuery("");
      opener.current = (event as CustomEvent<HTMLElement>).detail;
      setOpen(true);
    };
    window.addEventListener(BROWSE, show);
    return () => window.removeEventListener(BROWSE, show);
  }, []);

  useEffect(() => {
    const target = pending.current;
    if (!target || open || (target.path === path && target.search === search)) return;
    pending.current = null;
    const observer = new MutationObserver(() => { if (focusPage()) observer.disconnect(); });
    let timeout: number | undefined;
    const frame = requestAnimationFrame(() => {
      if (focusPage()) return;
      observer.observe(document.body, { childList: true, subtree: true });
      timeout = window.setTimeout(() => observer.disconnect(), 3000);
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.clearTimeout(timeout);
    };
  }, [open, path, search]);

  function select(event: MouseEvent<HTMLAnchorElement>, item: Destination) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (open) {
      setQuery("");
      leaving.current = true;
      setOpen(false);
    }
    const url = new URL(item.href, location.origin);
    if (url.pathname === path && url.searchParams.toString() === search) {
      pending.current = null;
      requestAnimationFrame(focusPage);
    } else pending.current = { path, search };
  }

  function save(next: string[], message: string) {
    setPins(next);
    try {
      localStorage.setItem(PIN_KEY, JSON.stringify(next));
      setStatus(message);
    } catch {
      setStatus(`${message} Changes could not be saved to this browser.`);
    }
  }

  function move(index: number, delta: number) {
    const next = [...pins];
    const id = next[index];
    let target = index + delta;
    while (target >= 0 && target < next.length && hiddenItem(destinationsById.get(next[target]))) target += delta;
    if (!id || target < 0 || target >= next.length) return;
    next.splice(index, 1);
    next.splice(target, 0, id);
    save(next, `${destinationsById.get(id)?.title} moved ${delta < 0 ? "up" : "down"}.`);
  }

  function toggleGroup(title: string) {
    setGroups((previous) => {
      const next = new Set(previous);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  }

  const hiddenItem = (item?: Destination) => Boolean(item?.view && hidden.includes(item.view));
  const searching = query.trim().length > 0;
  const visiblePins = pins.filter((id) => !hiddenItem(destinationsById.get(id)) && id !== todayDestination.id);
  const currentInPins = !searching && !!current && visiblePins.includes(current.id);
  const rendered = new Set<string>();
  const row = (item: Destination, { primary = false, pinned = false, badge = false, icon: Icon, context }: {
    primary?: boolean; pinned?: boolean; badge?: boolean; icon?: typeof Settings; context?: string;
  } = {}) => {
    const isCurrent = current?.id === item.id && (pinned === true || !currentInPins) && !rendered.has(item.id);
    if (isCurrent) rendered.add(item.id);
    const swatch = THEME_SWATCHES.get(item.id);
    return <div key={item.id} className="flex min-w-0 items-center">
      <Link href={item.href} prefetch={false} aria-current={isCurrent ? "page" : undefined} onClick={(event) => select(event, item)}
        className={cn("directory-row", primary && "font-semibold")}>
        {Icon && <Icon className="size-5 shrink-0" aria-hidden />}
        {swatch && <span aria-hidden className="grid h-4 w-6 shrink-0 grid-cols-2 overflow-hidden rounded border">
          <span style={{ background: swatch.swatch[0] }} /><span style={{ background: swatch.swatch[1] }} />
        </span>}
        <span className="min-w-0 break-words">
          {item.title}
          {(context !== undefined || item === destinationsById.get(item.id) && searching || item.id.includes("panel=fsd")) &&
            <small className="block text-xs opacity-80">{[context, item.description].filter(Boolean).join(" · ")}</small>}
        </span>
        {swatch?.id === world && <><Check className="ml-auto size-4 shrink-0" aria-hidden /><span className="sr-only">In use</span></>}
        {badge && <span role="img" aria-label="Needs attention" className="ml-auto size-2 shrink-0 rounded-full bg-warn" />}
      </Link>
      {editing && item.id !== todayDestination.id && <button type="button" className="directory-icon" aria-pressed={pins.includes(item.id)}
        aria-label={`${pins.includes(item.id) ? "Unpin" : "Pin"} ${item.title}`}
        onClick={() => save(pins.includes(item.id) ? pins.filter((id) => id !== item.id) : [...pins, item.id],
          pins.includes(item.id) ? `Unpinned ${item.title}.` : `Pinned ${item.title}.`)}>
        {pins.includes(item.id) ? <PinOff size={16} aria-hidden /> : <Pin size={16} aria-hidden />}
      </button>}
    </div>;
  };

  function directory(drawer: boolean) {
    rendered.clear();
    const results = searching ? destinations.filter((item) => matchesDestination(item, query, item.area)) : [];
    const hiddenResults = (searching ? results : destinations).filter(hiddenItem);
    return <nav aria-label="Journal directory" className="flex flex-col gap-2">
      {(drawer || editing) && <div className="flex min-h-11 items-center gap-2 rounded-xl border bg-surface-1 px-3">
        <Search size={17} aria-hidden />
        <input aria-label="Filter directory" placeholder="Find anything" type="search" value={query} onChange={(event) => setQuery(event.target.value)}
          className="min-w-0 flex-1 bg-transparent text-sm" />
      </div>}
      {searching ? <>
        {results.filter((item) => !hiddenItem(item)).map((item) => row(item, { context: item.area }))}
        {results.length === 0 && <p className="px-2 py-3 text-sm text-text-2">No matching pages or tools.</p>}
      </> : <>
        {row(todayDestination, { icon: TodayIcon, primary: true, badge: alerts > 0 })}
        <section aria-label="Pinned">
          <div className="flex min-h-11 items-center justify-between gap-1 px-2">
            <h2 className="text-sm text-text-2">Pinned</h2>
            <button type="button" aria-pressed={editing} className="min-h-11 rounded-lg px-2 text-xs hover:bg-surface-2" onClick={() => { if (editing) setQuery(""); setEditing(!editing); }}>
              {editing ? "Done" : "Edit pins"}
            </button>
          </div>
          {visiblePins.map((id, index) => {
            const item = destinationsById.get(id);
            if (!item) return null;
            // biome-ignore lint/a11y/noStaticElementInteractions: The drop target also has labelled keyboard reorder buttons.
            return <div key={id} onDragOver={editing ? (event) => { if (draggedPin.current) event.preventDefault(); } : undefined}
              onDrop={editing ? (event) => {
                const before = draggedPin.current;
                draggedPin.current = null;
                if (!before || before === id) return;
                event.preventDefault();
                const next = pins.filter((pin) => pin !== before);
                next.splice(next.indexOf(id), 0, before);
                save(next, "Pin order updated.");
              } : undefined}>
              {row(item, { pinned: true, icon: VIEWS.find((view) => view.name === item.view)?.icon ?? (item.id.includes("panel=fsd") ? CircleGauge : item.id.includes("replay=1") ? PlaySquare : Pin) })}
              {editing && <div className="flex justify-end">
                <span draggable={!drawer} aria-hidden onDragStart={() => { draggedPin.current = id; }}
                  onDragEnd={() => { draggedPin.current = null; }} className="directory-icon mr-auto cursor-grab max-[1199px]:hidden">
                  <GripVertical size={17} />
                </span>
                <button className="directory-icon" type="button" disabled={index === 0} onClick={() => move(pins.indexOf(id), -1)} aria-label={`Move ${item.title} up`}><ArrowUp size={16} aria-hidden /></button>
                <button className="directory-icon" type="button" disabled={index === visiblePins.length - 1} onClick={() => move(pins.indexOf(id), 1)} aria-label={`Move ${item.title} down`}><ArrowDown size={16} aria-hidden /></button>
              </div>}
            </div>;
          })}
          {visiblePins.length === 0 && <p className="px-2 text-sm text-text-2">No pins yet.</p>}
        </section>
        <div className="border-t pt-2">
          {branches.filter((branch) => drawer || branch.title !== "Settings").map((branch) => {
            const expanded = groups.has(branch.title);
            const Icon = branch.icon;
            const id = `directory-${drawer ? "drawer" : "rail"}-${branch.title.replaceAll(" ", "-").toLowerCase()}`;
            return <div key={branch.title}>
              <div className="flex items-center">
                {branch.overview
                  ? <div className="min-w-0 flex-1">{row({ ...branch.overview, title: branch.title }, { icon: Icon, primary: true, badge: branch.title === "Drives" && untagged > 0 })}</div>
                  : <button type="button" aria-expanded={expanded} aria-controls={id} className="directory-row font-semibold" onClick={() => toggleGroup(branch.title)}>
                      <Icon size={20} aria-hidden /><span>{branch.title}</span>
                      <ChevronDown size={16} aria-hidden className={cn("ml-auto", expanded && "rotate-180")} />
                    </button>}
                {branch.overview && <button className="directory-icon" type="button" aria-expanded={expanded} aria-controls={id}
                  aria-label={`${expanded ? "Collapse" : "Expand"} ${branch.title}`} onClick={() => toggleGroup(branch.title)}>
                  <ChevronDown size={16} aria-hidden className={cn(expanded && "rotate-180")} />
                </button>}
              </div>
              <div hidden={!expanded} id={id} className="directory-branch ml-3 border-l pl-2">
                {expanded && <>
                  {branch.sections.map((section) => <section key={section.title}>
                    <h3 className="px-2 pt-2 text-xs font-semibold text-text-2">{section.title}</h3>
                    {section.items.filter((item) => !hiddenItem(item)).map((item) => row(item))}
                  </section>)}
                  {branch.themes && <section>
                    <h3 className="px-2 pt-2 text-xs font-semibold text-text-2">Worlds</h3>
                    {WORLDS.map((option) => row(themeDestination(option.label, option.id)))}
                  </section>}
                </>}
              </div>
            </div>;
          })}
        </div>
      </>}
      {hiddenResults.length > 0 && <details className="border-t">
        <summary className="min-h-11 cursor-pointer px-2 py-3 text-sm text-text-2">Hidden in Simple mode</summary>
        {hiddenResults.map((item) => row(item, { context: item.area }))}
      </details>}
      <span role="status" className="sr-only">{status}</span>
    </nav>;
  }

  return <>
    <aside className="cockpit-glass sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col overflow-hidden border-r min-[1200px]:flex">
      <Link href={todayDestination.href} className="m-3 flex min-h-11 items-center gap-2 rounded-lg px-2 text-lg font-semibold">
        <BreathingMark /> Model 3 Journal
      </Link>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-2">{directory(false)}</div>
      <div className="flex shrink-0 items-center justify-between gap-1 border-t px-3 py-2 max-[450px]:flex-wrap">
        <Link href={settingsDestination.href} className="flex min-h-11 items-center gap-2 px-2 text-sm"><Settings size={18} aria-hidden />Settings{newStuff && <span role="img" aria-label="Updates available under What’s new" className="size-1.5 rounded-full bg-champagne" />}</Link>
        <StatusChip dotOnly />
      </div>
    </aside>
    <Sheet open={open} onOpenChange={setOpen} title="Browse" hideTitle hideClose placement="directory"
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (!leaving.current) opener.current?.focus({ preventScroll: true });
      }}>
      <div className="flex items-center justify-between gap-3 pt-[env(safe-area-inset-top)]">
        <p className="text-lg font-semibold">Browse</p>
        <button type="button" className="directory-icon" aria-label="Close Browse" onClick={() => setOpen(false)}><X size={20} aria-hidden /></button>
      </div>
      {open && directory(true)}
      <div className="mt-2 border-t py-3"><StatusChip /></div>
    </Sheet>
  </>;
}
