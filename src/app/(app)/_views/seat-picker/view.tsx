import Link from "next/link";

import { Btn } from "@/components/kit";
import type { DriveItem } from "@/server/drives";
import type { CarSnapshot } from "@/server/snapshot";

import { LiveSeat } from "./live";

const when = (d: Date) => d.toLocaleString("en-CA", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "UTC" });

/**
 * Driver's Seat entry (work order 7, L1, the View Dial part): which drive to ride? Today's latest, the last one, or one from the recent list. The seat itself
 * replays the saved samples of a finished drive, so a drive that is still in progress can be ridden once it has been saved (usually minutes after it ends).
 * "Ride along live" (live.tsx) appears while the car is driving: it follows the live position a few seconds behind, with the live speed.
 */
export function SeatPicker({ drives, driving, todayDay, live }: { drives: DriveItem[]; driving: boolean; todayDay: string; live?: { snapshot: CarSnapshot; tiles: "local" | "none"; theme: "dark" | "light" } }) {
  const recent = [...drives].sort((a, b) => b.start.getTime() - a.start.getTime()).slice(0, 8);
  const last = recent[0];
  const todays = recent.find((d) => d.start.toLocaleDateString("en-CA", { timeZone: "UTC" }) === todayDay);
  if (!last) return live ? <div className="mx-auto grid w-full max-w-2xl gap-4"><h2 className="t-serif text-3xl">Driver&apos;s Seat</h2><LiveSeat {...live} /><p className="t-subhead text-text-2">No recorded drives yet, so there is nothing else to ride.</p></div> : <p className="t-subhead text-text-2">No recorded drives yet, so there is nothing to ride.</p>;
  return (
    <div className="mx-auto grid w-full max-w-2xl gap-4">
      <header>
        <h2 className="t-serif text-3xl">Driver&apos;s Seat</h2>
        <p className="t-subhead mt-1 text-text-2">Sit behind the wheel on any drive you took. The numbers are the saved ones from that moment; the dusk scenery is an illustration.</p>
        {driving ? <p className="t-footnote mt-2 text-text-2">The car is driving now. This drive can be ridden once it has been saved, usually a few minutes after it ends.</p> : null}
      </header>
      {live ? <LiveSeat {...live} /> : null}
      <div className="flex flex-wrap gap-2">
        {todays ? <Btn asChild variant="primary"><Link href={`/drives/${todays.id}/seat`}>Today&apos;s latest drive</Link></Btn> : null}
        <Btn asChild variant={todays ? undefined : "primary"}><Link href={`/drives/${last.id}/seat`}>The last drive</Link></Btn>
      </div>
      <ul className="grid gap-1" aria-label="Recent drives">
        {recent.map((d) => (
          <li key={d.id}>
            <Link href={`/drives/${d.id}/seat`} className="press t-subhead flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 hover:bg-surface-2">
              <span>{when(d.start)}</span>
              <span className="text-text-2" data-private>{d.km.toFixed(1)} km{d.from && d.to ? ` · ${d.from} to ${d.to}` : ""}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
