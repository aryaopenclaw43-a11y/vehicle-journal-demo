import type { Metadata } from "next";

import { List, Row } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { FIELDS, PRICE_KINDS, SETTING_GROUPS } from "@/lib/settings-schema";
import { SETTINGS_GROUPS } from "@/lib/settings-pages";
import { read } from "@/server/db";
import { getSettings } from "@/server/journal-data";

import { showField } from "./_format";
import { DemoTour } from "./_components/demo-tour";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const [settings, prices] = await Promise.all([
    getSettings(),
    read<{ kind: string; price: number }>(
      "select distinct on (kind) kind, price from journal.price_history where effective_from <= current_date order by kind, effective_from desc",
    ),
  ]);

  // A one-line summary of current values under each row.
  const summary = (slug: string, schema?: string) => {
    if (slug === "prices")
      return PRICE_KINDS.slice(0, 2)
        .map((k) => {
          const p = prices.find((x) => x.kind === k.kind);
          return p ? `${k.label.split(" ")[0]} $${p.price}` : null;
        })
        .filter(Boolean)
        .join(" · ");
    if (slug === "phone") return "Available on this computer";
    if (slug === "backups" || slug === "move") return "Demo storage information";
    if (slug === "telegram") return "Unavailable in this demo";
    if (slug === "api") return "Fictional vehicle readings";
    const g = SETTING_GROUPS.find((x) => x.id === schema);
    return (g?.fields ?? [])
      .filter((f) => !/_lat$|_lon$/.test(f.key))
      .slice(0, 2)
      .map((f) => `${f.label.replace(/ (before tax|total)$/, "")} ${showField(FIELDS.get(f.key) ?? f, settings[f.key])}`)
      .join(" · ");
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" />
      <List heading="Get started">
        <Row label="Guided tour" sub="See six views with fictional records. Close the tour to return to your previous display settings." right={<DemoTour />} chevron={false} />
        <Row label="Choose a simpler layout" sub="Keep the core pages and hide optional views and effects." href="/settings/simple-mode" />
        <Row label="Adjust appearance" sub="Choose a theme, increase text size or change motion settings." href="/settings/appearance" />
        <Row label="Customize Home" sub="Choose the cards and page you want to see first." href="/settings/home" />
      </List>
      {SETTINGS_GROUPS.map((g) => (
        <List key={g.title} heading={g.title}>
          {g.pages.map((p) => (
            <Row key={p.slug} icon={p.icon} tone={g.title === "System" ? "muted" : "accent"} label={p.title} sub={summary(p.slug, p.schema)} href={`/settings/${p.slug}`} />
          ))}
        </List>
      ))}
    </div>
  );
}
