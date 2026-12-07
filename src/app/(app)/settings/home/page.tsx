import Link from "next/link";
import { Card } from "@/components/kit";
import { getSettings, sStr } from "@/server/journal-data";
import { attachments, isPreviewPhoto } from "@/server/vault/attachments";
import { saveHomeHero, saveHomeView } from "./actions";
import { MotivationSettings } from "./motivation-settings";
export const dynamic = "force-dynamic";
export default async function HomeSettings() {
  const [s, files] = await Promise.all([getSettings(), attachments().catch(() => [])]);
  const photos = files.filter(isPreviewPhoto).map((file) => ({ value: file.id, label: file.name }));
  const photo = sStr(s, "why_i_drive_photo", "");
  return (
    <div className="grid gap-4">
      <h1 className="t-large-title">Home view</h1>
      <div className="flex flex-wrap gap-2">
        <Link href="/?view=today" className="inline-flex min-h-11 items-center rounded-xl border px-3 text-sm">Open Today</Link>
        <Link href="/?view=board" className="inline-flex min-h-11 items-center rounded-xl border px-3 text-sm">Open Board layout</Link>
        <Link href="/settings/appearance?panel=scenes#home-scenes" className="inline-flex min-h-11 items-center rounded-xl border px-3 text-sm">Home scenes</Link>
      </div>
      <Card title="Preferred opening view" subtitle="The Today shortcut always opens Today.">
        <form action={saveHomeView} className="flex flex-wrap gap-2">
          <select
            defaultValue={["map", "board", "cabin", "anatomy", "garage"].includes(String(s.home_start_page)) ? String(s.home_start_page) : "today"}
            name="view"
            aria-label="Default Home view"
            className="min-h-11 max-w-full rounded-xl border bg-surface-2 px-3"
          >
            <option value="today">Today · Car and shortcuts</option>
            <option value="map">Drive map · Replay a day</option>
            <option value="board">Board · Dashboard cards</option>
            <option value="cabin">Cabin · Sit in the car</option>
            <option value="anatomy">Anatomy · The car taken apart</option>
            <option value="garage">Garage · Your own room</option>
          </select>
          <button type="submit" className="press min-h-11 rounded-xl bg-champagne px-4 font-semibold text-on-accent">
            Save
          </button>
        </form>
      </Card>
      <Card title="Board hero">
        <form action={saveHomeHero} className="flex flex-wrap gap-2">
          <select defaultValue={s.home_hero === "compact" ? "compact" : "showroom"} name="hero" aria-label="Board hero" className="min-h-11 max-w-full rounded-xl border bg-surface-2 px-3">
            <option value="showroom">Showroom · the car on a lit stage</option>
            <option value="compact">Compact · the original battery card</option>
          </select>
          <button type="submit" className="press min-h-11 rounded-xl bg-champagne px-4 font-semibold text-on-accent">
            Save
          </button>
        </form>
      </Card>
      <MotivationSettings enabled={s.home_motivation !== false} text={sStr(s, "why_i_drive", "")}
        photo={photos.some(({ value }) => value === photo) ? photo : ""} photos={photos} />
    </div>
  );
}
