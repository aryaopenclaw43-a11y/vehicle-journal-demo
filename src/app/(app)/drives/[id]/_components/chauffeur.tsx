import { Card, InfoButton } from "@/components/kit";
import type { Chauffeur } from "@/lib/chauffeur";

/** A smoothness figure for one drive, from changes in speed. An estimate, labelled as one. */
export function ChauffeurCard({ c }: { c: Chauffeur }) {
  return (
    <Card
      title="Smoothness"
      subtitle="An estimate"
      info={
        <InfoButton title="How smoothness is worked out" math={[
          { label: "Hard accelerations (over 2.5 m/s²)", value: String(c.hardAccel) },
          { label: "Hard braking (over 3 m/s²)", value: String(c.hardBrake) },
          { label: "Distance", value: `${c.km.toFixed(1)} km` },
          { label: "Score", value: `${c.score}`, note: "100 minus 12 for every hard event per 10 km" },
        ]}>
          <p>Counted from the speed samples TeslaMate saved ({c.samples} steps). It cannot see traffic or the road, so a busy city drive will look rougher than a quiet one. It is only for this drive and never feeds any other figure.</p>
        </InfoButton>
      }
    >
      <p className="t-title-2 figure">{c.score}<span className="t-subhead text-text-2"> / 100</span></p>
      <p className="t-subhead mt-1 text-text-2">{c.hardAccel + c.hardBrake === 0 ? "No hard acceleration or braking." : `${c.hardAccel} hard ${c.hardAccel === 1 ? "acceleration" : "accelerations"} and ${c.hardBrake} hard ${c.hardBrake === 1 ? "stop" : "stops"}.`}</p>
    </Card>
  );
}
