import type { Metadata } from "next";
import { cookies } from "next/headers";

import { Card } from "@/components/kit";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { MAX_ZONES } from "@/lib/privacy-zones";
import { getZones, zoneSources } from "@/server/privacy-zones";

import { AddZoneForm, RemoveZone } from "./forms";

export const metadata: Metadata = { title: "Privacy zones" };
export const dynamic = "force-dynamic";

export default async function PrivacyZonesPage() {
  if ((await cookies()).get("demo")?.value === "1") {
    return <div className="grid gap-4"><h1 className="t-large-title">Privacy zones</h1><Card>Privacy zones are hidden in Demo.</Card></div>;
  }
  const [zones, sources] = await Promise.all([getZones().catch(() => []), zoneSources().catch(() => [])]);
  return (
    <div className="grid gap-4">
      <h1 className="t-large-title">Privacy zones</h1>
      <p className="t-subhead text-text-2">Protect places such as home or a friend's house with a circle. A drive poster, a daily cover and a road-trip patch start and end their trail at the edge of the circle, so a keepsake you share never shows where the door is. The middle of a trail is never changed, and this page and your private maps are not affected. Circles are centred on a place you already have rather than drawn on a map.</p>
      <DiscreetPanel>
        <Card title="Protected places" subtitle={zones.length ? `${zones.length} of ${MAX_ZONES}` : undefined}>
          {zones.length === 0 ? <p className="t-subhead text-text-2">No privacy zones yet.</p> : (
            <ul className="grid gap-3" data-private>
              {zones.map((z) => (
                <li key={z.id} className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0"><p className="t-body">{z.name}</p><p className="t-footnote text-text-2">{z.radius} m radius</p></div>
                  <RemoveZone id={z.id} name={z.name} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        {zones.length < MAX_ZONES && <Card title="Protect a place"><AddZoneForm sources={sources} /></Card>}
      </DiscreetPanel>
    </div>
  );
}
