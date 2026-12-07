import { Card, InfoButton } from "@/components/kit";
import { habitSentence, ZONES } from "@/lib/care";

type Share = { above90: number | null; below10: number | null; fast: number | null };

function Bar({ label, value, zone, good, help, need }: { label: string; value: number | null; zone: number; good: string; help: string; need: string }) {
  return (
    <li className="grid gap-1">
      <div className="flex items-baseline justify-between gap-2 t-subhead">
        <span className="font-medium">{label}</span>
        <span className="text-text-2">{value == null ? need : `${value < 10 ? value.toFixed(1) : Math.round(value)}%`}</span>
      </div>
      <div className="relative h-3 rounded-full bg-surface-2" role="img" aria-label={value == null ? `${label}: ${need}` : `${label}: ${Math.round(value)} percent. The kind zone is ${good}.`}>
        {/* the kind zone is the left part of the bar */}
        <span className="absolute inset-y-0 left-0 rounded-l-full bg-good/25" style={{ width: `${Math.min(100, zone)}%` }} />
        {value != null && <span className="absolute inset-y-0 left-0 rounded-full bg-champagne" style={{ width: `${Math.min(100, Math.max(1.5, value))}%` }} />}
        <span aria-hidden className="absolute inset-y-[-3px] w-px bg-text-3" style={{ left: `${Math.min(100, zone)}%` }} />
      </div>
      <p className="t-footnote text-text-2">{help} The kind zone is {good}.</p>
    </li>
  );
}

/** Three gentle measures over the last 90 days. No score and no red: general good practice, not a diagnosis. */
export function HabitsCard({ share, parkedDays, fastSessions }: { share: Share; parkedDays: number; fastSessions: number }) {
  return (
    <Card
      title="Battery habits"
      subtitle="The last 90 days"
      info={
        <InfoButton title="Battery habits">
          <p>Three general good-practice measures, not a diagnosis and not a score. Sitting parked at a very high charge, running very low, and a lot of fast charging all wear a battery a little faster. Each bar marks a &quot;kind to the battery&quot; zone.</p>
          <p>The two parked measures come from the Journal&apos;s own 15-minute snapshots and need 14 days of them (there are {parkedDays}). The fast-charging share is the energy from DC fast chargers over all energy added, from {fastSessions} sessions in the last 90 days.</p>
        </InfoButton>
      }
    >
      <p className="t-headline">{habitSentence(share)}</p>
      <ul className="mt-4 grid gap-4">
        <Bar label={ZONES.above90.label} value={share.above90} zone={ZONES.above90.kind} good={ZONES.above90.good} help="Share of parked time." need={`needs 14 days of snapshots (has ${parkedDays})`} />
        <Bar label={ZONES.below10.label} value={share.below10} zone={ZONES.below10.kind} good={ZONES.below10.good} help="Share of parked time." need={`needs 14 days of snapshots (has ${parkedDays})`} />
        <Bar label={ZONES.fast.label} value={share.fast} zone={ZONES.fast.kind} good={ZONES.fast.good} help="Of the energy added." need="needs 3 charging sessions" />
      </ul>
    </Card>
  );
}
