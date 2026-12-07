import Link from "next/link";

import type { DriveItem } from "@/server/drives";

const rnd = (seed: number) => {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

function Flake({ id }: { id: number }) {
  const r = rnd(id * 7919);
  // One arm: a main spine with side branches whose lengths and angles come from the drive's id, then six copies.
  const branches = Array.from({ length: 3 + Math.floor(r() * 3) }, () => ({ at: 0.2 + r() * 0.65, len: 0.15 + r() * 0.3, ang: 28 + r() * 38 }));
  const tip = r() > 0.5;
  return (
    <svg viewBox="-50 -50 100 100" className="w-full" aria-hidden="true">
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <g key={a} transform={`rotate(${a})`} stroke="#cfe6ff" strokeWidth="1.6" strokeLinecap="round" fill="none">
          <line x1="0" y1="0" x2="0" y2="-42" />
          {branches.map((b, i) => (
            <g key={i} transform={`translate(0 ${-42 * b.at})`}>
              <line x1="0" y1="0" x2={-42 * b.len * Math.sin((b.ang * Math.PI) / 180) * 2} y2={-42 * b.len * Math.cos((b.ang * Math.PI) / 180) * 2} />
              <line x1="0" y1="0" x2={42 * b.len * Math.sin((b.ang * Math.PI) / 180) * 2} y2={-42 * b.len * Math.cos((b.ang * Math.PI) / 180) * 2} />
            </g>
          ))}
          {tip ? <circle cx="0" cy="-43" r="2" fill="#cfe6ff" /> : null}
        </g>
      ))}
    </svg>
  );
}

/** A snowflake for every winter drive (work order 8, item 79, first version): each drive recorded below 0 °C gets its own six-armed flake, drawn from its id so it never changes. */
export function Snowflakes({ drives }: { drives: DriveItem[] }) {
  const cold = drives.filter((d) => d.temp != null && d.temp < 0).sort((a, b) => b.start.getTime() - a.start.getTime());
  return (
    <div className="mx-auto grid max-w-4xl gap-3">
      <h2 className="t-serif text-3xl">A snowflake for every winter drive</h2>
      <p className="t-subhead text-text-2">{cold.length ? `${cold.length} ${cold.length === 1 ? "drive" : "drives"} below freezing so far. Each flake is unique to its drive and opens it.` : "No drive below freezing has been recorded yet. The first one will earn a snowflake."}</p>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
        {cold.slice(0, 60).map((d) => (
          <li key={d.id}>
            <Link href={`/drives/${d.id}`} className="press grid gap-0.5 rounded-xl bg-[#0d1424] p-2 text-center text-xs text-text-2">
              <Flake id={d.id} />
              <span>{d.start.toLocaleDateString("en-CA", { timeZone: "UTC", month: "short", day: "numeric" })}</span>
              <span data-private>{`${(d.temp as number).toFixed(1)} °C`.replace("-", "−")} · {d.km.toFixed(1)} km</span>
            </Link>
          </li>
        ))}
      </ul>
      {cold.length > 60 ? <p className="t-footnote text-text-3">The 60 most recent are shown.</p> : null}
    </div>
  );
}
