import type { CarSnapshot } from "@/server/snapshot";

/**
 * The Front Page's words (work order 7, R1, first version). Every headline is a template filled only with figures that are in the shared snapshot, so no sentence
 * can say something the dashboard does not know. The most unusual true thing about the day wins; when nothing stands out the headline says so plainly.
 * The cover picture is chosen by the winning headline (generated cover art, mood only). Not built yet: sixty patterns, stored back issues. Twelve patterns are here.
 */
export type FrontInput = {
  snapshot: CarSnapshot;
  hour: number; // local hour, 0 to 23
  outside: number | null; // live outside temperature when known
  battery: number | null;
  range: number | null;
  charging: boolean;
  driving: boolean;
  sky: "clear" | "cloud" | "rain" | "snow";
  distanceRecord: string | null;
  discreet: boolean;
  hide: boolean; // hide amounts or privacy: money figures become dots
  day: string; // YYYY-MM-DD
};
export type Story = { label: string; title: string; text: string; figure: string; href: string };
export type Front = { cover: string; coverLabel: string; headline: string; deck: string; edition: "Morning" | "Evening"; stories: Story[]; sidebar: { label: string; text: string }[] };

const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const pick = <T,>(day: string, list: T[]) => list[hash(day) % list.length];

export function composeFront(i: FrontInput): Front {
  const s = i.snapshot;
  const km = s.today?.km ?? null;
  const earned = s.today?.earned ?? 0;
  const money = (n: number) => (i.hide ? "$•••" : `$${Math.round(n).toLocaleString("en-CA")}`);
  const km1 = km == null ? "–" : `${Math.round(km)} km`;
  const temp = i.outside ?? s.saved.outside;
  const cold = temp != null && temp <= -15;
  const warm = temp != null && temp >= 28;
  const week = s.week;
  const pct = week.goal && week.goal > 0 ? week.earned / week.goal : null;

  const weekday = new Date(`${i.day}T12:00:00Z`).getUTCDay();
  const weekend = weekday === 0 || weekday === 6;
  const month = Number(i.day.slice(5, 7));
  const afterDark = i.hour >= 22 || i.hour < 5;

  // Candidates, each with how unusual it is (higher wins). All of them use only true figures.
  const c: { score: number; headline: string; deck: string; cover: string; coverLabel: string }[] = [];
  if (i.distanceRecord) c.push({ score: 10, headline: "A distance record.", deck: `${i.distanceRecord}, the most recorded in a day.`, cover: "new-record", coverLabel: "A new record" });
  if (cold) c.push({ score: 9, headline: pick(i.day, ["A deep freeze outside.", "Cold enough to hurt."]), deck: `${Math.round(temp as number)} °C at the car.`.replace("-", "−") , cover: "cold-morning", coverLabel: "A cold morning" });
  if (warm) c.push({ score: 8, headline: "A hot one.", deck: `${Math.round(temp as number)} °C at the car.` , cover: "heat-wave", coverLabel: "A hot day" });
  if (pct != null && pct >= 1) c.push({ score: 9, headline: "Weekly goal reached.", deck: i.hide ? "This week's earnings are above the goal." : `${money(week.earned)} against a goal of ${money(week.goal ?? 0)}.`, cover: "milestone", coverLabel: "A milestone" });
  else if (pct != null && pct >= 0.8) c.push({ score: 7, headline: "Almost at this week's goal.", deck: i.hide ? "More than four fifths of the way there." : `${money(week.earned)} of ${money(week.goal ?? 0)}.`, cover: "busy-day", coverLabel: "A busy week" });
  if (km != null && km >= 100) c.push({ score: 8, headline: weekend ? "A long day on the road this weekend." : "A long day on the road.", deck: `${km1} so far today.`, cover: weekend ? "weekend-trip" : "long-drive", coverLabel: weekend ? "A weekend on the road" : "A long drive" });
  if (earned > 0 && km != null && km > 0) c.push({ score: 7, headline: pick(i.day, ["The car earned its keep.", "A working day."]), deck: i.hide ? `${km1} driven today.` : `${km1} driven, ${money(earned)} earned.` , cover: "busy-day", coverLabel: "A busy day" });
  if (km != null && km > 0 && earned === 0) c.push({ score: 4, headline: pick(i.day, ["A few kilometres on the road.", "A day on the road."]), deck: `${km1} today.` , cover: "market-day", coverLabel: "A market scene" });
  if (i.charging) c.push({ score: 6, headline: "Plugged in and filling up.", deck: i.battery != null ? `The battery is at ${Math.round(i.battery)}%.` : "The car is charging." , cover: "warm-charge", coverLabel: "A warm charge" });
  if (i.driving) c.push({ score: 7, headline: "On the road right now.", deck: i.battery != null ? `${Math.round(i.battery)}% battery.` : "The car is driving." , cover: "long-drive", coverLabel: "On the road" });
  if (i.sky === "snow") c.push({ score: 6, headline: "Snow in the forecast.", deck: "Today's forecast calls for snow." , cover: "first-snow", coverLabel: "Snow" });
  if (i.sky === "rain") c.push({ score: 5, headline: "A wet day ahead.", deck: "Today's forecast calls for rain." , cover: "storm", coverLabel: "A wet day" });
  if (!i.discreet && s.docCount > 0 && s.doc && s.doc.left != null && s.doc.left <= 14) c.push({ score: 6, headline: "A paper to renew soon.", deck: `${s.doc.title} runs out in ${s.doc.left} ${s.doc.left === 1 ? "day" : "days"}.` , cover: "quiet-day", coverLabel: "A quiet day" });
  if (s.wash?.daysSince === 0) c.push({ score: 6, headline: "A wash day.", deck: "A car wash is marked in the care log today.", cover: "wash-day", coverLabel: "A wash day" });
  if (/^\d{4}-12-2[45]$/.test(i.day)) c.push({ score: 3, headline: "The holiday edition.", deck: "The day's journal on the December holidays.", cover: "holiday-lights", coverLabel: "Holiday lights" });
  if (month === 9 || month === 10) c.push({ score: 2, headline: "An autumn day.", deck: "An autumn edition of the journal.", cover: "harvest", coverLabel: "Autumn on the prairie" });
  if (month >= 3 && month <= 5 && temp != null && temp > 0) c.push({ score: 2, headline: "A spring day above freezing.", deck: `${Math.round(temp)} °C at the car.`, cover: "spring-thaw", coverLabel: "Spring on the prairie" });
  if (weekend && km === 0 && !i.driving) c.push({ score: 2, headline: "A quiet weekend in the drive log.", deck: "No completed drives are recorded for today.", cover: "day-off", coverLabel: "A quiet weekend road" });
  c.push({ score: 1, headline: km == null ? "Today's drive figures are unavailable." : "A quiet edition.", deck: i.battery != null ? `Battery at ${Math.round(i.battery)}%.` : "Battery level unavailable.", cover: afterDark ? "late-night" : "rest-day", coverLabel: afterDark ? "Late night" : "A rest day" });
  c.sort((a, b) => b.score - a.score);
  const lead = c[0];

  const stories: Story[] = [
    {
      label: "Money",
      title: pct == null ? "No weekly goal is set" : pct >= 1 ? "The week's goal is met" : "This week's earnings",
      text: pct == null ? "Set a weekly goal in Settings to see it here." : i.hide ? "Amounts are hidden." : `${money(week.earned)} of this week's ${money(week.goal ?? 0)}.`,
      figure: i.hide ? "•••" : pct == null ? "–" : `${Math.round(pct * 100)}%`,
      href: "/money",
    },
    {
      label: "The Road",
      title: km == null ? "Distance unavailable" : "Recorded distance today",
      text: km == null ? "No distance reading is available for today." : `${km1} recorded${s.today?.kwh ? `, ${s.today.kwh.toFixed(1)} kWh charged` : ""}.`,
      figure: km1,
      href: "/drives",
    },
    {
      label: "The Car",
      title: i.charging ? "Charging" : i.driving ? "Driving" : "Parked",
      text: i.range != null ? `${Math.round(i.range)} km of range${temp != null ? `, ${Math.round(temp)} °C outside` : ""}.`.replace("-", "−") : "Range is not known right now.",
      figure: i.battery != null ? `${Math.round(i.battery)}%` : "–",
      href: "/battery",
    },
  ];

  const sidebar: { label: string; text: string }[] = [];
  if (s.lookBack.drives > 0) sidebar.push({ label: "A month ago", text: `${s.lookBack.drives} ${s.lookBack.drives === 1 ? "drive" : "drives"}, ${Math.round(s.lookBack.km)} km on ${s.lookBack.day}.` });
  else sidebar.push({ label: "A month ago", text: `The car did not drive on ${s.lookBack.day}.` });
  if (!i.discreet && s.doc && s.doc.left != null) sidebar.push({ label: "Next paper due", text: `${s.doc.title}, in ${s.doc.left} ${s.doc.left === 1 ? "day" : "days"}.` });
  if (s.wash?.daysSince != null) sidebar.push({ label: "Last wash", text: `${s.wash.daysSince} ${s.wash.daysSince === 1 ? "day" : "days"} ago.` });

  return { cover: lead.cover, coverLabel: lead.coverLabel, headline: lead.headline, deck: lead.deck, edition: i.hour < 12 ? "Morning" : "Evening", stories, sidebar };
}
