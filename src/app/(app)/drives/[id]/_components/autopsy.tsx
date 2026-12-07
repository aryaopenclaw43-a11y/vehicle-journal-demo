import { Card, InfoButton } from "@/components/kit";
import type { Autopsy } from "@/server/autopsy";

const TONES = ["var(--info)", "var(--accent)", "var(--good)"];

/** The drive autopsy card: one stacked bar, plain words, an estimate. Shown only with enough comparable drives. */
export function AutopsyCard({ a }: { a: Autopsy }) {
  const mag = Math.abs(a.pct);
  const more = a.pct > 0;
  if (mag < 10) {
    return (
      <Card title="Drive autopsy" info={<Info a={a} />}>
        <p className="t-headline">About as much as usual.</p>
        <p className="t-subhead mt-1 text-text-2">{Math.round(a.whKm)} Wh/km against your usual {Math.round(a.usual)}. An estimate from {a.n} other drives.</p>
      </Card>
    );
  }
  const segs = [...a.parts.map((p, i) => ({ label: p.label, pct: p.pct, color: TONES[i % TONES.length], basis: p.basis })), { label: "Everything else", pct: a.rest.pct, color: "var(--text-3)", basis: "What the factors above do not explain, including heating and cooling, which is not recorded per drive" }].filter((s) => s.pct > 0.4);
  const total = segs.reduce((s, x) => s + x.pct, 0) || 1;
  return (
    <Card title="Drive autopsy" subtitle="An estimate" info={<Info a={a} />}>
      <p className="t-headline">Why this drive used {Math.round(mag)}% {more ? "more" : "less"} than usual</p>
      <div role="img" aria-label={segs.map((s) => `${s.label} ${Math.round(s.pct)} percent`).join(", ")} className="mt-3 flex h-4 overflow-hidden rounded-full bg-surface-2">
        {segs.map((s) => (
          <span key={s.label} style={{ width: `${(s.pct / total) * 100}%`, background: s.color }} />
        ))}
      </div>
      <ul className="t-subhead mt-3 grid gap-1.5">
        {segs.map((s) => (
          <li key={s.label} className="flex items-start gap-2">
            <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-[3px]" style={{ background: s.color }} />
            <span>
              <span className="font-medium">{s.label} {Math.round(s.pct)}%</span>
              <span className="block text-text-2">{s.basis}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Info({ a }: { a: Autopsy }) {
  return (
    <InfoButton title="How the autopsy works" math={[
      { label: "This drive", value: `${Math.round(a.whKm)} Wh/km` },
      { label: "Your usual (median of other drives of 3 km or more)", value: `${Math.round(a.usual)} Wh/km`, note: `${a.n} drives` },
      { label: "Difference", value: `${a.pct > 0 ? "+" : ""}${Math.round(a.pct)}%` },
    ]}>
      <p>Each factor is your own median for drives like this one (the same 5 °C band, a similar average speed, short or long) against the median of all your drives. The factors are shares of the difference and never add up to more than it.</p>
      <p>It is an estimate. The factors overlap, a cold day is also often a short trip, and heating is not recorded per drive, so it sits in everything else. Hidden when fewer than five comparable drives exist.</p>
    </InfoButton>
  );
}
