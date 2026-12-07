import { cookies } from "next/headers";

import { Card } from "@/components/kit";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { getPlacePrompts, namedPlaces } from "@/server/place-prompts";
import { TZ } from "@/server/journal-data";

import { PromptForm, RemoveName } from "./name-forms";

const when = (d: Date | string | null) => (d ? new Date(d).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: TZ }) : null);

/** Spots the car keeps arriving at that have no name, and the places already named. Hidden in Demo. */
export async function NamePlaces() {
  if ((await cookies()).get("demo")?.value === "1") return null;
  const [prompts, named] = await Promise.all([getPlacePrompts(3).catch(() => []), namedPlaces().catch(() => [])]);
  if (!prompts.length && !named.length) return null;
  return (
    <DiscreetPanel>
      {prompts.length > 0 && (
        <Card title="Name this place" subtitle="Spots you keep stopping at that have no name yet">
          <ul id="name-places" className="grid gap-4" data-private>
            {prompts.map((p) => <li key={p.cell} className="border-b border-separator pb-4 last:border-b-0 last:pb-0"><PromptForm cell={p.cell} stops={p.stops} last={when(p.last)} /></li>)}
          </ul>
        </Card>
      )}
      {named.length > 0 && (
        <Card title="Places you named" subtitle="They show by these names in your drives">
          <ul className="grid gap-3" data-private>
            {named.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2"><span className="t-body">{p.name}</span><RemoveName id={p.id} name={p.name} /></li>
            ))}
          </ul>
        </Card>
      )}
    </DiscreetPanel>
  );
}
