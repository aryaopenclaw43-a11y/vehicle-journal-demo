import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";

import { Card } from "@/components/kit/card";
import { Disclosure } from "@/components/kit/disclosure";
import { List, Row } from "@/components/kit/list";
import { PageHeader } from "@/components/page-header";
import { FIELDS, type Field, PRICE_KINDS, SETTING_GROUPS } from "@/lib/settings-schema";
import { settingsPage } from "@/lib/settings-pages";
import { cn } from "@/lib/cn";
import { WhatsNewList, WishList } from "../_components/about";
import { EngineRoomView } from "../_components/engine-room";
import { getEngineRoom } from "@/server/engine-room";
import { recentNightShifts } from "@/server/night-shift";
import { WHATS_NEW } from "@/lib/whats-new";
import { listWishes } from "@/server/wishes";
import { read } from "@/server/db";
import { getSettings, today } from "@/server/journal-data";
import { getSceneAppearance, sceneOptions } from "@/server/scene-appearance";

import { listRules } from "@/server/tag-rules";

import { ActivityLog } from "../_components/activity";
import { DataGaps, HealthLines, Outages } from "../_components/health";
import { showField } from "../_format";
import { TagRules } from "../_components/tag-rules";
import { ThreeDHelp } from "../_components/three-d-help";
import { ACCENTS, isAccent } from "@/lib/accent";
import { DisplaySwitches, ReplayTour, EarlierPrice, PlaceButton, type PriceRow, PriceRowItem, PrefMenu, SceneRows, SettingRow, SettingSwitch, TireAlertRow } from "../_components/setting-rows";
import { IllustrationClip } from "@/components/views/illustration-clip";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = settingsPage((await params).slug);
  return { title: p?.title ?? "Settings" };
}

export default async function SettingsSubPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = settingsPage(slug);
  if (!page) notFound();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.title} />
      <Body slug={slug} schema={page.schema} />
    </div>
  );
}

async function Body({ slug, schema }: { slug: string; schema?: string }) {
  if (schema) return <SchemaRows schema={schema} slug={slug} />;
  if (slug === "prices") return <Prices />;
  if (slug === "health")
    return (
      <div className="flex flex-col gap-6">
        <HealthLines />
          <Outages />
        <DataGaps />
      </div>
    );
  if (slug === "engine-room") return <EngineRoomView e={await getEngineRoom()} nights={(await recentNightShifts(10)).map((n) => ({ ...n, started_at: n.started_at.toISOString() }))} />;
  if (slug === "move") return <MoveCard />;
  if (slug === "activity") return <ActivityLog />;
  if (slug === "whats-new") return <WhatsNewList entries={WHATS_NEW} />;
  if (slug === "3d-help") return <ThreeDHelp />;
  if (slug === "wishes") return <WishList wishes={await listWishes()} />;
  if (slug === "tag-rules") return <TagRules rules={await listRules()} />;
  if (slug === "appearance") return <Appearance />;
  if (slug === "telegram") return <Telegram />;
  if (slug === "backups") return <Backups />;
  if (slug === "api") return <Api />;
  return <Phone />;
}

async function SchemaRows({ schema, slug }: { schema: string; slug: string }) {
  const [settings, units] = await Promise.all([getSettings(), cookies().then((c) => (c.get("units")?.value === "bar" ? "bar" : "psi") as "psi" | "bar")]);
  const g = SETTING_GROUPS.find((x) => x.id === schema);
  if (!g) notFound();
  const autoTagOn = settings.school_auto_tag !== false;
  const row = (f: Field) =>
    f.kind === "bool" ? (
      <SettingSwitch key={f.key} setting={f.key} value={settings[f.key] !== false} label={f.label} help={f.help} />
    ) : f.key === "tpms_low_bar" ? (
      <TireAlertRow key={f.key} bar={typeof settings.tpms_low_bar === "number" ? settings.tpms_low_bar : null} units={units} label={f.label} help={f.help} />
    ) : (
      <SettingRow key={f.key} setting={f.key} value={settings[f.key]} label={f.label} disabled={!autoTagOn && (f.key === "school_morning" || f.key === "school_afternoon")} display={f.key === "car_name" && !settings[f.key] ? "Model 3 Premium" : showField(FIELDS.get(f.key) ?? f, settings[f.key])} />
    );
  const coords = (f: Field) => /_lat$|_lon$/.test(f.key);

  return (
    <>
      {slug === "places" && (
        <Card title="Set a place from the car" subtitle="Park at the place, wait for the car to wake up, then press the button. Sessions and school tags are redone right away.">
          <div className="flex flex-wrap gap-3">
            <PlaceButton which="home" />
            <PlaceButton which="school" />
          </div>
        </Card>
      )}
      <List footer={g.intro}>{g.fields.filter((f) => !(slug === "places" && coords(f))).map(row)}</List>
      {slug === "places" && (
        <Card>
          <Disclosure label="Enter coordinates by hand">
            <List>{g.fields.filter(coords).map(row)}</List>
          </Disclosure>
        </Card>
      )}
    </>
  );
}

async function Prices() {
  const rows = await read<PriceRow & { kind: string }>("select id, kind, price, effective_from::text as from, note from journal.price_history order by kind, effective_from");
  const now = today();
  return (
    <div className="flex flex-col gap-6">
      <List footer="Prices change, so each one starts on a date. Earlier months keep the price they had.">
        {PRICE_KINDS.map((k) => {
          const hist = rows.filter((r) => r.kind === k.kind);
          return <PriceRowItem key={k.kind} kind={k.kind} label={k.label} unit={k.unit} today={now} current={[...hist].reverse().find((r) => r.from <= now) ?? hist[0]} />;
        })}
      </List>
      {PRICE_KINDS.map((k) => {
        const hist = rows.filter((r) => r.kind === k.kind);
        if (hist.length < 2) return null;
        return (
          <Card key={k.kind}>
            <Disclosure label={`${k.label}: earlier prices (${hist.length - 1})`}>
              <List>
                {[...hist].reverse().map((h) => (
                  <EarlierPrice key={h.id} row={h} unit={k.unit} />
                ))}
              </List>
            </Disclosure>
          </Card>
        );
      })}
    </div>
  );
}

async function Appearance() {
  const c = await cookies();
  const theme = c.get("theme")?.value ?? "dark";
  const units = c.get("units")?.value === "bar" ? "bar" : "psi";
  const accent = isAccent(c.get("accent")?.value) ? (c.get("accent")?.value as string) : "champagne";
  const text = c.get("text")?.value === "large" ? "large" : "normal";
  const { choice, scene, reason } = await getSceneAppearance(c.get("scene")?.value);
  return (
    <>
      <section id="home-scenes" className="scroll-mt-36"><List heading="Home scenes">
        <SceneRows
          value={choice}
          autoLabel={choice === "auto" ? scene?.label ?? "Minimal" : undefined}
          autoReason={reason}
          options={sceneOptions()}
          phoneMotion={c.get("scene-phone-motion")?.value === "on"}
          matchAccent={c.get("scene-accent")?.value === "on"}
        />
      </List></section>
      {scene?.video ? (
        <div className="max-w-xl">
          <IllustrationClip key={scene.video} poster={scene.still.large} smallPoster={scene.still.small} alt={scene.label} clip={scene.video} label="scene motion" caption="An illustrated scene with gentle motion." />
        </div>
      ) : null}
      <List footer="Kept in this browser. Tire pressure is always stored in bar; units only change how it shows and what you type.">
        <Row
          label="Appearance"
          right={<PrefMenu name="theme" label="Appearance" value={theme} options={[{ value: "system", label: "System" }, { value: "light", label: "Ivory (light)" }, { value: "dark", label: "Obsidian (dark)" }, { value: "night", label: "Night drive" }, { value: "sunset", label: "Automatic at sunset" }]} />}
          chevron={false}
        />
        <Row label="Units for tire pressure" right={<PrefMenu name="units" label="Tire pressure units" value={units} options={[{ value: "psi", label: "psi" }, { value: "bar", label: "bar" }]} />} chevron={false} />
        <Row label="Accent colour" right={<PrefMenu name="accent" label="Accent colour" value={accent} options={ACCENTS} />} chevron={false} />
        <Row label="Text size" right={<PrefMenu name="text" label="Text size" value={text} options={[{ value: "normal", label: "Normal" }, { value: "large", label: "Large (15% bigger)" }]} />} chevron={false} />
        <DisplaySwitches />
        <ReplayTour />
      </List>
    </>
  );
}

function Telegram() {
  return <Card title="Notifications" subtitle="External messaging is disabled in this demo." />;
}

function Backups() {
  return <Card title="Backups" subtitle="Compose stores the fictional database, demo uploads and Vault in dedicated volumes." />;
}

function MoveCard() {
  return <Card title="Move to another computer" subtitle="Copy the release source and start a separate demo with Docker Compose." />;
}

function Api() {
  return <Card title="Vehicle connection" subtitle="The vehicle feed is simulated locally." />;
}

function Phone() {
  return <Card title="Local access" subtitle="The demo is available on the computer running Docker." />;
}
