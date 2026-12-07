"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { Check, ChevronRight, ListChecks, MoreHorizontal } from "lucide-react";
import { toast } from "@/lib/toast";
import type { RouteMark } from "@/lib/route-signature";

import { Btn, Card, EmptyState, List, Menu, MenuItem, Row, Sheet, TextField } from "@/components/kit";
import { useIsMobile } from "@/hooks/use-mobile";

export type DriveView = {
  id: number;
  /** Formatted on the server, so the browser's own time-zone data can't disagree. */
  when: string;
  /** Demo region calendar day (yyyy-mm-dd), its label, and the time of day, all made on the server. */
  day: string;
  dayLabel: string;
  time: string;
  km: number;
  minutes: number;
  from: string | null;
  to: string | null;
  whKm: number | null;
  temp: number | null;
  speedMax: number | null;
  powerMax: number | null;
  tag: string | null;
  mark?: RouteMark;
};

import { DriveTicket } from "@/components/drive-ticket";

const TAG: Record<string, string> = { uber: "Uber", family: "Family", personal: "Personal" };
const short = (p: string | null) => (p ? p.split(",")[0] : "Unknown place");
const title = (d: DriveView) => `${short(d.from)} → ${short(d.to)}`;

/** Master and detail: a list of drives on the left, the route map and that drive's numbers on the right. */
export function DriveExplorer({ drives, total }: { drives: DriveView[]; total?: number }) {
  const mobile = useIsMobile();
  const router = useRouter();
  // Item 33: select several drives (checkboxes; on a phone, press and hold a row) and tag them together.
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const hold = useRef<number | null>(null);
  const [bookmarkOpen, setBookmarkOpen] = useState(false);
  const [note, setNote] = useState("");
  async function bookmarkAll() {
    const { bookmarkDrives } = await import("../actions");
    const r = await bookmarkDrives([...picked], note);
    if (r.ok) {
      toast.success(r.message);
      setBookmarkOpen(false);
      setNote("");
      stop();
      router.refresh();
    } else toast.error(r.message);
  }
  const toggle = (id: number) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const stop = () => {
    setSelecting(false);
    setPicked(new Set());
  };
  async function tagAll(tag: "uber" | "family" | "personal" | "clear") {
    const { tagDrives } = await import("../actions");
    const r = await tagDrives([...picked], tag);
    if (r.ok) {
      toast.success(r.message);
      stop();
      router.refresh();
    } else toast.error(r.message);
  }
  const [selected, setSelected] = useState<number | null>(drives[0]?.id ?? null);
  const [shown, setShown] = useState(25);
  const sel = drives.find((d) => d.id === selected) ?? null;
  // Phone: drives grouped by day. Day totals count every drive of that day, even ones not shown yet.
  const days = useMemo(() => {
    const totals = new Map<string, { n: number; km: number }>();
    for (const d of drives) {
      const t = totals.get(d.day) ?? { n: 0, km: 0 };
      totals.set(d.day, { n: t.n + 1, km: t.km + d.km });
    }
    const out: { day: string; label: string; total: number; km: number; items: DriveView[] }[] = [];
    for (const d of drives.slice(0, shown)) {
      let g = out[out.length - 1];
      if (!g || g.day !== d.day) {
        const t = totals.get(d.day) ?? { n: 0, km: 0 };
        g = { day: d.day, label: d.dayLabel, total: t.n, km: t.km, items: [] };
        out.push(g);
      }
      g.items.push(d);
    }
    return out;
  }, [drives, shown]);

  useEffect(() => {
    if (!drives.some((d) => d.id === selected)) setSelected(drives[0]?.id ?? null);
  }, [drives, selected]);

  if (!drives.length) {
    return (
      <Card>
        <EmptyState>No drives in this period. Pick a longer one.</EmptyState>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="t-footnote text-text-2">{total != null && total !== drives.length ? `${drives.length} of ${total} drives` : `${drives.length} ${drives.length === 1 ? "drive" : "drives"}`}</p>
          {mobile && !selecting ? (
            <Menu
              trigger={
                <button type="button" aria-label="More" className="press -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-text-2 hover:bg-surface-3">
                  <MoreHorizontal className="size-[22px]" strokeWidth={1.75} aria-hidden />
                </button>
              }
            >
              <MenuItem onSelect={() => setSelecting(true)}>
                <ListChecks className="size-5" aria-hidden />
                Select drives
              </MenuItem>
            </Menu>
          ) : (
            <Btn variant={selecting ? "primary" : "plain"} onClick={() => (selecting ? stop() : setSelecting(true))}>
              <ListChecks aria-hidden />
              {selecting ? "Done" : "Select"}
            </Btn>
          )}
        </div>
        {/* Shift-click on a desktop row starts selecting, as a press and hold does on a phone. The Select button is the keyboard route. */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: shift-click is an extra way in; Select and each row's checkbox are the keyboard route */}
        <div
          onClickCapture={(e) => {
            if (!e.shiftKey || selecting) return;
            const id = Number((e.target as HTMLElement).closest("[data-row]")?.getAttribute("data-row"));
            if (!id) return;
            e.preventDefault();
            e.stopPropagation();
            setSelecting(true);
            setPicked(new Set([id]));
          }}
          onPointerDown={(e) => {
            if (selecting || e.pointerType !== "touch") return;
            const id = Number((e.target as HTMLElement).closest("[data-row]")?.getAttribute("data-row"));
            if (!id) return;
            hold.current = window.setTimeout(() => {
              setSelecting(true);
              setPicked(new Set([id]));
              hold.current = null;
            }, 550);
          }}
          onPointerUp={() => hold.current && window.clearTimeout(hold.current)}
          onPointerMove={() => hold.current && window.clearTimeout(hold.current)}
          onPointerCancel={() => hold.current && window.clearTimeout(hold.current)}
        >
        {mobile ? (
          <div className="flex flex-col gap-4">
            {days.map((g) => (
              <section key={g.day}>
                <h2 className="t-footnote sticky z-10 -mx-4 bg-background/90 px-8 py-2 font-medium text-text-2 backdrop-blur" style={{ top: "calc(56px + env(safe-area-inset-top))" }}>
                  {g.label} · {g.total} {g.total === 1 ? "drive" : "drives"} · {g.km.toFixed(0)} km
                </h2>
                <div className="overflow-hidden rounded-[20px] border bg-surface-1">
                  {g.items.map((d) => (
                    <PhoneRow key={d.id} d={d} selecting={selecting} picked={picked.has(d.id)} onTap={() => (selecting ? toggle(d.id) : router.push(`/drives/${d.id}`))} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
        <List>
          {drives.slice(0, shown).map((d) => (
            <Row
              key={d.id}
              dataRow={String(d.id)}
              wrap
              right={selecting ? <span aria-hidden="true" className={`grid size-6 place-items-center rounded-full border ${picked.has(d.id) ? "border-transparent bg-champagne text-on-accent" : "border-text-3"}`}>{picked.has(d.id) && <Check className="size-4" strokeWidth={2.5} />}</span> : undefined}
              label={<span className="t-headline" data-private>{title(d)}</span>}
              sub={`${d.when} · ${d.minutes} min${d.whKm != null ? ` · ${Math.round(d.whKm)} Wh/km` : ""}${d.temp != null ? ` · ${Math.round(d.temp)} °C` : ""}${d.tag ? ` · ${TAG[d.tag] ?? d.tag}` : ""}`}
              value={<span className="t-headline text-foreground">{d.km.toFixed(1)} km</span>}
              selected={!selecting && !mobile && d.id === selected}
              onClick={() => {
                if (selecting) return toggle(d.id);
                setSelected(d.id);
              }}
            />
          ))}
        </List>
        )}
        </div>
        {drives.length > shown && (
          <Btn className="mt-4 w-full" onClick={() => setShown((n) => n + 25)}>
            Show {Math.min(25, drives.length - shown)} more
          </Btn>
        )}
      </div>

      {/* Desktop: sticky detail card. On a phone a tap opens the drive page itself. */}
      {!mobile && (
        <div className="lg:sticky lg:top-20">
          <DriveDetail drive={sel} />
        </div>
      )}
      {selecting && (
        <div className="material float-shadow fixed inset-x-3 z-40 mx-auto flex max-w-md items-center gap-2 rounded-full p-2 pl-5" style={{ bottom: "calc(92px + env(safe-area-inset-bottom))" }}>
          <span className="t-subhead flex-1 tabular-nums">{picked.size} selected</span>
          <Menu
            trigger={
              <Btn variant="primary" disabled={picked.size === 0}>
                Tag as
              </Btn>
            }
          >
            <MenuItem onSelect={() => void tagAll("uber")}>Uber</MenuItem>
            <MenuItem onSelect={() => void tagAll("family")}>Family</MenuItem>
            <MenuItem onSelect={() => void tagAll("personal")}>Personal</MenuItem>
            <MenuItem onSelect={() => void tagAll("clear")}>Clear tags</MenuItem>
          </Menu>
          <Btn disabled={picked.size === 0} onClick={() => setBookmarkOpen(true)}>Bookmark</Btn>
          <Btn disabled={picked.size === 0} onClick={() => setPicked(new Set())}>Clear</Btn>
          <Btn onClick={stop}>Done</Btn>
        </div>
      )}
      <Sheet open={bookmarkOpen} onOpenChange={setBookmarkOpen} title={`Bookmark ${picked.size} ${picked.size === 1 ? "drive" : "drives"}`}>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void bookmarkAll(); }}>
          <TextField label="Note" aria-label="Bookmark note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
          <p className="t-footnote text-text-2">One bookmark at the start of each selected drive, with this note. Find them in the Time Machine and on Time bookmarks.</p>
          <div className="flex gap-2"><Btn type="button" onClick={() => setBookmarkOpen(false)}>Cancel</Btn><Btn type="submit" variant="primary" disabled={!note.trim()}>Save bookmarks</Btn></div>
        </form>
      </Sheet>
    </div>
  );
}

const TAG_CHIP: Record<string, string> = { uber: "bg-info/15 text-info", family: "bg-good/15 text-good", personal: "bg-surface-3 text-text-2" };

/** One drive on a phone, as a boarding-pass ticket (G5, 20). */
function PhoneRow({ d, selecting, picked, onTap }: { d: DriveView; selecting: boolean; picked: boolean; onTap: () => void }) {
  return (
    <button type="button" data-row={d.id} onClick={onTap} className="press relative flex min-h-[60px] w-full items-center gap-3 px-4 py-3 text-left after:absolute after:right-0 after:bottom-0 after:left-4 after:h-px after:bg-separator last:after:hidden active:bg-surface-3">
      <DriveTicket id={d.id} from={d.from} to={d.to} time={d.time} minutes={d.minutes} km={d.km} whKm={d.whKm} tag={d.tag} mark={d.mark} className="flex-1" />
      {selecting ? (
        <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full border ${picked ? "border-transparent bg-champagne text-on-accent" : "border-text-3"}`}>
          {picked && <Check className="size-4" strokeWidth={2.5} />}
        </span>
      ) : (
        <ChevronRight className="size-[18px] shrink-0 text-text-3" strokeWidth={1.75} aria-hidden />
      )}
    </button>
  );
}

function DriveDetail({ drive, bare }: { drive: DriveView | null; bare?: boolean }) {
  const body = (
    <div className="flex flex-col gap-4">
      <RouteMap drive={drive} />
      {drive && (
        <Btn variant="primary" asChild>
          <Link href={`/drives/${drive.id}`}>Open drive: map replay, efficiency and notes</Link>
        </Btn>
      )}
      {drive && (
        <dl className="grid grid-cols-3 gap-x-4 gap-y-3">
          {[
            ["Distance", `${drive.km.toFixed(1)} km`],
            ["Time", `${drive.minutes} min`],
            ["Energy", drive.whKm != null ? `${Math.round(drive.whKm)} Wh/km` : "–"],
            ["Outside", drive.temp != null ? `${Math.round(drive.temp)} °C` : "–"],
            ["Top speed", drive.speedMax != null ? `${Math.round(drive.speedMax)} km/h` : "–"],
            ["Peak power", drive.powerMax != null ? `${Math.round(drive.powerMax)} kW` : "–"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="t-footnote text-text-2">{k}</dt>
              <dd className="t-headline tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
  if (bare) return body;
  return <Card title={drive ? title(drive) : "Route"} subtitle={drive?.when}>{body}</Card>;
}

function RouteMap({ drive }: { drive: DriveView | null }) {
  const [pts, setPts] = useState<[number, number][] | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");

  useEffect(() => {
    if (!drive) return;
    let cancel = false;
    setState("loading");
    fetch(`/api/drives/${drive.id}/route`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j: { points: [number, number][] }) => {
        if (!cancel) {
          setPts(j.points);
          setState("idle");
        }
      })
      .catch(() => !cancel && setState("error"));
    return () => {
      cancel = true;
    };
  }, [drive]);

  const W = 600;
  const H = 380;
  const path = useMemo(() => {
    if (!pts || pts.length < 2) return null;
    const lat0 = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const kx = Math.cos((lat0 * Math.PI) / 180);
    const xs = pts.map((p) => p[1] * kx);
    const ys = pts.map((p) => -p[0]);
    const minx = Math.min(...xs);
    const maxx = Math.max(...xs);
    const miny = Math.min(...ys);
    const maxy = Math.max(...ys);
    const w = Math.max(maxx - minx, 1e-6);
    const h = Math.max(maxy - miny, 1e-6);
    const pad = 44;
    const sc = Math.min((W - 2 * pad) / w, (H - 2 * pad) / h);
    const ox = (W - w * sc) / 2;
    const oy = (H - h * sc) / 2;
    const point = (i: number) => [ox + (xs[i] - minx) * sc, oy + (ys[i] - miny) * sc] as const;
    const d = pts.map((_, i) => `${i ? "L" : "M"}${point(i)[0].toFixed(1)} ${point(i)[1].toFixed(1)}`).join("");
    return { d, s: point(0), e: point(pts.length - 1) };
  }, [pts]);

  return (
    <figure className="overflow-hidden rounded-[20px] bg-surface-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={drive ? `Route from ${short(drive.from)} to ${short(drive.to)}` : "Route map"}>
        {Array.from({ length: 6 }, (_, i) => (
          <line key={`v${i}`} x1={60 + i * 100} x2={60 + i * 100} y1={0} y2={H} stroke="var(--separator)" />
        ))}
        {Array.from({ length: 4 }, (_, i) => (
          <line key={`h${i}`} y1={50 + i * 95} y2={50 + i * 95} x1={0} x2={W} stroke="var(--separator)" />
        ))}
        {path && state !== "loading" ? (
          <>
            <path d={path.d} fill="none" stroke="var(--accent)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={path.s[0]} cy={path.s[1]} r={8} fill="var(--surface-2)" stroke="var(--accent)" strokeWidth={3} />
            <circle cx={path.e[0]} cy={path.e[1]} r={8} fill="var(--accent)" />
          </>
        ) : (
          <text x={W / 2} y={H / 2} textAnchor="middle" fill="var(--text-2)" fontSize="16">
            {state === "loading" ? "Loading route" : state === "error" ? "Couldn't load this route" : "Route not stored for this drive"}
          </text>
        )}
      </svg>
      <figcaption className="t-caption px-4 py-2 text-text-3">Open circle is the start, filled is the end.</figcaption>
    </figure>
  );
}
