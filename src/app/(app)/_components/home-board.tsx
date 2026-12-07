"use client";

import { type ReactNode, useRef, useState } from "react";

import { ArrowDown, ArrowUp, GripVertical, Pencil, Volume2 } from "lucide-react";
import { toast } from "@/lib/toast";

import { Btn, Switch } from "@/components/kit";
import { cn } from "@/lib/cn";
import { speak } from "@/lib/feedback";

import { saveHomeLayout } from "../home-actions";
import { SinceLastLook } from "./since-last-look";
import { MeterPreview } from "./meter-preview";
import { HighwaySignsCard } from "./highway-signs-card";
import { TripMetersCard } from "./trip-meters-card";
import Link from "next/link";
import { Card } from "@/components/kit/card";
import { FreshnessDot } from "@/components/kit/freshness-dot";
import { WorkspacePanel } from "./workspace-panel";

/** span is the width on a wide screen, in twelfths. On a phone every card is full width. */
export type HomeCard = { key: string; label: string; node: ReactNode; span: 3 | 4 | 5 | 6 | 7 | 12; locked?: boolean; asOf?: string | null; asOfSource?: string };

type Layout = { order: string[]; hidden: string[]; smart: boolean };
const DETAIL_CARDS: Record<string, string> = { map: "Board map", vitals: "Vital signs", yearring: "Year ring", flow: "Energy flow" };
const SPAN = { 3: "md:col-span-3 lg:col-span-3", 4: "md:col-span-3 lg:col-span-4", 5: "md:col-span-6 lg:col-span-5", 6: "md:col-span-6 lg:col-span-6", 7: "md:col-span-6 lg:col-span-7", 12: "md:col-span-6 lg:col-span-12" } as const;

/**
 * Items 23 and 24: "Edit Home" lets the owner drag cards into a new order (or use the move up and move down buttons)
 * and switch cards off. Hidden cards wait in a list at the bottom. The battery card cannot be hidden.
 * The order and the hidden list are saved in the journal settings, so they follow the owner to every device.
 */
/** G3 (12): with Smart order on, the cards that matter at this hour come first. The manual order is kept underneath. */
const SMART: [number, number, string[]][] = [
  [5, 11, ["chargeby", "weather", "battery"]],
  [11, 17, ["trip", "today", "attention"]],
];
const SMART_EVENING = ["money", "tomorrow", "recap"];
const smartKeys = (hour: number) => SMART.find(([a, b]) => hour >= a && hour < b)?.[2] ?? SMART_EVENING;

export function HomeBoard({ cards: existingCards, order: savedOrder, hidden: savedHidden, title, sub, smart: savedSmart = false, hour = 12, greeting }: { cards: HomeCard[]; order: string[]; hidden: string[]; title: string; sub?: string | null; smart?: boolean; hour?: number; greeting?: string }) {
  const optional: HomeCard[] = [
    { key: "since-visit", label: "Since you last looked", span: 6, node: <SinceLastLook /> },
    { key: "meter", label: "The Meter", span: 6, node: <MeterPreview /> },
    { key: "highway-signs", label: "Highway signs", span: 6, node: <HighwaySignsCard /> },
    { key: "trip-meters", label: "Trip meters", span: 6, node: <TripMetersCard /> },
    { key: "shift-plan", label: "Shift game plan", span: 6, node: hour >= 12 && hour < 18 ?
      <Card title="Shift game plan"><Link href="/trips/earnings/game-plan" className="inline-flex min-h-11 items-center text-champagne">See tomorrow’s comparable shifts</Link></Card> : null },
  ];
  const cards = [...existingCards, ...optional];
  const keys = cards.map((c) => c.key);
  const start = [...savedOrder.filter((k) => keys.includes(k)), ...keys.filter((k) => !savedOrder.includes(k))];
  const [order, setOrder] = useState(start);
  const [hidden, setHidden] = useState([
    ...savedHidden.filter((k) => k !== "battery"),
    ...optional.map((card) => card.key).filter((key) => !savedOrder.includes(key) && !savedHidden.includes(key)),
  ]);
  const [editing, setEditing] = useState(false);
  const [smart, setSmart] = useState(savedSmart);
  const [previewOrder, setPreviewOrder] = useState(false);
  const [saveState, setSaveState] = useState<{ kind: "idle" | "saving" | "saved" | "failed"; message?: string }>({ kind: "idle" });
  const confirmed = useRef<Layout>({ order, hidden, smart });
  const queued = useRef<Layout | null>(null);
  const sending = useRef(false);
  const drag = useRef<string | null>(null);
  const byKey = new Map(cards.map((c) => [c.key, c]));

  async function persist(layout: Layout) {
    queued.current = layout;
    setSaveState({ kind: "saving" });
    if (sending.current) return;
    sending.current = true;
    while (queued.current) {
      const draft = queued.current;
      queued.current = null;
      const result = await saveHomeLayout(draft).catch(() => ({ ok: false, message: "Could not reach the Journal." }));
      if (result.ok) confirmed.current = draft;
      if (!queued.current) setSaveState(result.ok ? { kind: "saved" } : { kind: "failed", message: result.message });
    }
    sending.current = false;
  }

  function commit(order: string[], hidden: string[], smart: boolean) {
    setOrder(order);
    setHidden(hidden);
    setSmart(smart);
    void persist({ order, hidden, smart });
  }

  function restoreSavedLayout() {
    setOrder(confirmed.current.order);
    setHidden(confirmed.current.hidden);
    setSmart(confirmed.current.smart);
    setSaveState({ kind: "idle" });
  }
  const manual = order.filter((k) => !hidden.includes(k) && byKey.has(k));
  // While editing, the manual order is shown so it can be changed; otherwise Smart order lifts this hour's cards to the front.
  const lift = smart && !editing ? smartKeys(hour).filter((k) => manual.includes(k)) : [];
  const shownKeys = [...lift, ...manual.filter((k) => !lift.includes(k))];
  const move = (k: string, d: -1 | 1) => {
    const i = order.indexOf(k);
    // Move past the next visible card, so a press always changes what is on screen.
    let j = i + d;
    while (j >= 0 && j < order.length && hidden.includes(order[j])) j += d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    next.splice(i, 1);
    next.splice(j, 0, k);
    commit(next, hidden, smart);
  };
  const drop = (onto: string) => {
    const k = drag.current;
    drag.current = null;
    if (!k || k === onto) return;
    const next = order.filter((x) => x !== k);
    next.splice(next.indexOf(onto), 0, k);
    commit(next, hidden, smart);
  };
  const toggle = (k: string, show: boolean) => commit(order, show ? hidden.filter((x) => x !== k) : [...hidden, k], smart);
  const hiddenCards = order.filter((k) => hidden.includes(k) && byKey.has(k));

  return (
    <div className="flex flex-col gap-4">
      <SinceLastLook tracking />
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          {greeting && <p className="t-serif text-text-2">{greeting}</p>}
          <h1 className="t-large-title">{title}</h1>
          {sub && <p className="t-subhead max-w-[72ch] text-text-2">{sub}</p>}
        </div>
        {sub && (
          <Btn variant="secondary" className="shrink-0" aria-label="Read my brief aloud" onClick={() => !speak(`${title}. ${sub}`) && toast.error("This device has no voice to read with.")}>
            <Volume2 aria-hidden />
            <span className="hidden sm:inline">Read my brief</span>
          </Btn>
        )}
        <Btn variant={editing ? "primary" : "secondary"} className="shrink-0" aria-label={editing ? undefined : "Edit Board"} onClick={() => setEditing((e) => !e)}>
          {editing ? "Done" : <><Pencil aria-hidden /><span className="hidden sm:inline">Edit Board</span></>}
        </Btn>
      </header>

      {saveState.kind !== "idle" && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-1 text-sm">
          <p role="status">{saveState.kind === "saving" ? "Saving Board layout…" : saveState.kind === "saved" ? "Board layout saved" : `Board layout unsaved. ${saveState.message}`}</p>
          {saveState.kind === "failed" && <>
            <Btn onClick={() => void persist({ order, hidden, smart })}>Retry</Btn>
            <Btn onClick={restoreSavedLayout}>Restore saved layout</Btn>
          </>}
        </div>
      )}
      <div className="grid grid-flow-dense gap-4 md:grid-cols-6 lg:grid-cols-12">
        {shownKeys.map((k, i) => {
          const c = byKey.get(k) as HomeCard;
          return (
            <div
              key={k}
              className={cn("home-card min-w-0", SPAN[c.span], c.asOf && c.node && "relative", !editing && "empty:hidden [&>*]:h-full", editing && "relative rounded-[24px] outline outline-2 outline-dashed outline-offset-4 outline-champagne/30")}
              ref={editing ? (node) => {
                if (!node) return;
                const over = (e: DragEvent) => { if (drag.current) e.preventDefault(); };
                const place = (e: DragEvent) => { if (drag.current) { e.preventDefault(); drop(k); } };
                node.addEventListener("dragover", over);
                node.addEventListener("drop", place);
                return () => { node.removeEventListener("dragover", over); node.removeEventListener("drop", place); };
              } : undefined}
            >
              {editing && (
                <div className="material mb-2 flex items-center gap-1 rounded-full py-1 pr-2 pl-1">
                  <span
                    draggable
                    onDragStart={() => {
                      drag.current = k;
                    }}
                    onDragEnd={() => { drag.current = null; }}
                    aria-hidden="true"
                    className="grid size-11 cursor-grab place-items-center text-text-3 active:cursor-grabbing"
                  >
                    <GripVertical className="size-[22px]" strokeWidth={1.75} />
                  </span>
                  <span className="t-subhead min-w-0 flex-1 truncate font-semibold">{c.label}</span>
                  <button type="button" aria-label={`Move ${c.label} up`} disabled={i === 0} onClick={() => move(k, -1)} className="press grid size-11 place-items-center rounded-full hover:bg-surface-3 disabled:opacity-40">
                    <ArrowUp className="size-5" strokeWidth={1.75} aria-hidden />
                  </button>
                  <button type="button" aria-label={`Move ${c.label} down`} disabled={i === shownKeys.length - 1} onClick={() => move(k, 1)} className="press grid size-11 place-items-center rounded-full hover:bg-surface-3 disabled:opacity-40">
                    <ArrowDown className="size-5" strokeWidth={1.75} aria-hidden />
                  </button>
                  {c.locked ? (
                    <span className="t-caption px-2 text-text-3">Locked</span>
                  ) : (
                    <Switch aria-label={`Show ${c.label}`} checked onCheckedChange={() => toggle(k, false)} className="mx-2" />
                  )}
                </div>
              )}
              {c.node && !editing && DETAIL_CARDS[k]
                ? <WorkspacePanel id={`board-${k}`} title={DETAIL_CARDS[k]}>{c.node}</WorkspacePanel>
                : c.node ?? (editing ? <p className="p-3 text-sm text-text-2">No content available right now.</p> : null)}
              {c.asOf && c.node && !editing ? <FreshnessDot asOf={c.asOf} source={c.asOfSource ?? c.label} /> : null}
            </div>
          );
        })}
      </div>

      {editing && (
        <div className="grid gap-2">
        <div className="flex min-h-11 items-center justify-between gap-3 rounded-[20px] border bg-surface-1 px-4">
          <span>
            <span className="t-headline block">Smart order</span>
            <span className="t-footnote text-text-2">Morning: charge-by, weather, battery. Daytime: live trip, today, attention. Evening: money, tomorrow, recap. Your own order returns when this is off.</span>
          </span>
          <Switch aria-label="Smart order" checked={smart} onCheckedChange={(on) => commit(order, hidden, on)} />
        </div>
        <Btn className="w-fit" aria-expanded={previewOrder} onClick={() => setPreviewOrder(!previewOrder)}>Preview smart order</Btn>
        {previewOrder && <ol className="list-decimal space-y-1 pl-6 text-sm text-text-2">
          {[...smartKeys(hour).filter((key) => manual.includes(key)), ...manual.filter((key) => !smartKeys(hour).includes(key))]
            .map((key) => <li key={key}>{byKey.get(key)?.label}</li>)}
        </ol>}
        </div>
      )}

      {editing && hiddenCards.length > 0 && (
        <section aria-label="Hidden cards" className="rounded-[20px] border bg-surface-1 p-4">
          <h2 className="t-headline">Hidden cards ({hiddenCards.length})</h2>
          <ul className="mt-2">
            {hiddenCards.map((k) => (
              <li key={k} className="flex min-h-11 items-center justify-between gap-3 border-b border-separator py-1 last:border-0">
                <span className="t-body">{byKey.get(k)?.label}</span>
                <Switch aria-label={`Show ${byKey.get(k)?.label}`} checked={false} onCheckedChange={() => toggle(k, true)} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
