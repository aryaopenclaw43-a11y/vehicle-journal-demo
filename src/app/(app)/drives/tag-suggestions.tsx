import { cookies } from "next/headers";

import { Card } from "@/components/kit";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import type { Tag } from "@/lib/tag-suggestions";
import { getTagSuggestions } from "@/server/tag-suggestions";

import { AcceptTag } from "./tag-suggestion-button";

const WORD: Record<Tag, string> = { uber: "Uber", family: "Family", personal: "Personal" };

/** Suggested tags for recent untagged drives, from how the owner tagged similar drives. Nothing is tagged until Accept is pressed. Hidden in Demo. */
export async function TagSuggestions() {
  if ((await cookies()).get("demo")?.value === "1") return null;
  const found = await getTagSuggestions(5).catch(() => []);
  if (!found.length) return null;
  return (
    <DiscreetPanel>
      <Card title="Suggested tags" subtitle="From how you tagged similar drives. Nothing is tagged until you accept.">
        <ul className="grid gap-4" data-private>
          {found.map((s) => (
            <li key={s.driveId} className="border-separator flex flex-wrap items-center justify-between gap-3 border-b pb-4 last:border-b-0 last:pb-0">
              <div className="min-w-0">
                <p className="t-body">{s.from} → {s.to}</p>
                <p className="t-footnote text-text-2">{s.when} · {s.km.toFixed(1)} km</p>
                <p className="t-subhead">{s.reason}</p>
              </div>
              <AcceptTag driveId={s.driveId} tag={s.tag} label={WORD[s.tag]} />
            </li>
          ))}
        </ul>
      </Card>
    </DiscreetPanel>
  );
}
