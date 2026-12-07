import { KeyNumbers } from "@/components/key-numbers";
import { TodayHome } from "./_components/today-home";
import { getLatestCompletedDrive, getTrack } from "@/server/drives";
import { routeThumbnail } from "@/lib/replay";
import { cookies } from "next/headers";
import type { ReactNode } from "react";

import { CircleAlert } from "lucide-react";

import { AutoRefresh } from "@/components/auto-refresh";
import type { MapTiles } from "@/components/map/journal-map";
import { getAlerts } from "@/server/alerts";
import { lastEntries } from "@/server/entries";
import { read } from "@/server/db";
import { getTomorrowPlan, usualFirstDriveMinutes } from "@/server/car-plan";
import { getBrief, getNotes, getOdometer, getOpenTrip, getPlace, getSavedTirePressures, getService, getToday, getWeatherStrip } from "@/server/home";
import { pickTiles } from "@/server/map-tiles";
import { money as fmtMoney } from "@/lib/format";
import { getCharges, getSettings, sStr, today, TZ } from "@/server/journal-data";
import { getAllDrives, localDay } from "@/server/drive-data";
import { getDrives } from "@/server/drives";
import { carId } from "@/server/live";
import { getHomeMoney, getMoneyPage } from "@/server/money";
import { getMotivation } from "@/server/motivation";
import { homeQuestions } from "@/server/questions/registry";
import { getWinter } from "@/server/winter";

import { AddEarningsButton } from "./_components/add-earnings";
import { HomeLastEntry } from "./money/_components/entry-context";
import { AlertsStrip } from "./_components/alerts-strip";
import { BatteryHero } from "./_components/battery-hero";
import { TodayCard, WeatherCard } from "./_components/home-cards";
import { getSourceTimes, newest } from "@/server/freshness";
import { type HomeCard, HomeBoard } from "./_components/home-board";
import { NotesCard, ServiceCard, TripCard } from "./_components/home-live-cards";
import { MoneyDials, MonthTiles } from "./_components/home-money";
import { EnergyFlow } from "./_components/energy-flow";
import { HomeQuestions } from "./_components/home-questions";
import { ChargeBy } from "./_components/charge-by";
import { TomorrowCard } from "./_components/tomorrow-card";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { LiveMapCard } from "./_components/live-map";
import Link from "next/link";
import { dayId, getNote, mindHref } from "@/server/vault/files";
import { timelineJumps } from "@/server/timeline";
import { validDay } from "@/lib/timeline";
import { Btn, Card } from "@/components/kit";
import { YearRing } from "@/components/year-ring";
import { awayDays } from "@/server/away";
import { figure } from "@/server/prepared";
import { VitalSigns } from "./_components/vital-signs";
import { getSleepDays } from "@/server/car-history";
import { MiniTrail } from "@/components/mini-trail";
import { HighlandGallery } from "./_components/highland-gallery";
import { TimeMachine } from "./_components/time-machine/time-machine";
import { MotivationProgress, TonightNudge } from "./_components/tonight-nudge";
import { StoryCard } from "./_components/story-card";
import { OutageCardView } from "./_components/outage-card";
import { ViewHost } from "./_views/host";
import { isNewView, type NewViewName } from "./_views/registry";
import { NightNote } from "./_components/night-note";
import { recentNightShifts } from "@/server/night-shift";
import { SeasonChecklist } from "./_components/season-checklist";
import { getChecklist } from "@/server/care";
import { getOutageCard } from "@/server/outage";
import { DailyRings } from "./_components/daily-rings";
import { getStory } from "@/server/story";

export const dynamic = "force-dynamic";

async function loadCar() {
  const [p] = await read<{ date: Date; battery_level: number | null; rated_battery_range_km: number | null; odometer: number | null }>(
    "select date, battery_level, rated_battery_range_km, odometer from positions where car_id = $1 order by date desc limit 1",
    [carId],
  );
  const [s] = await read<{ last: Date | null }>(
    `select greatest((select max(date) from positions where car_id = $1),
                     (select max(start_date) from states where car_id = $1),
                     (select max(end_date) from charging_processes where car_id = $1)) as last`,
    [carId],
  );
  const [eff] = await read<{ efficiency: number | null }>("select efficiency::float as efficiency from cars where id = $1", [carId]);
  // L8: after a charge ends, a one-line summary stays until the next drive.
  const [lc] = await read<{ kwh: number | null; a: number | null; b: number | null; ended: Date }>(
    `select cp.charge_energy_added::float as kwh, cp.start_battery_level as a, cp.end_battery_level as b, cp.end_date as ended
       from charging_processes cp
      where cp.car_id = $1 and cp.end_date is not null
        and cp.end_date > coalesce((select max(start_date) from drives where car_id = $1), 'epoch')
      order by cp.end_date desc limit 1`,
    [carId],
  );
  const lastCharge = lc
    ? `Last charge: ${lc.kwh != null ? `${lc.kwh.toFixed(1)} kWh, ` : ""}${lc.a}% to ${lc.b}%, finished ${lc.ended.toLocaleString("en-CA", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: TZ })}.`
    : null;
  return {
    efficiency: eff?.efficiency ?? null,
    lastCharge,
    fallback: {
      battery: p?.battery_level ?? null,
      range: p?.rated_battery_range_km ?? null,
      at: p?.date.toISOString() ?? null,
      odometer: p?.odometer ?? null,
    },
    lastSeen: s?.last?.toISOString() ?? null,
  };
}

const ok = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : null);

const addDaysStr = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

function prior(day:string, months:number) {
  const [y,m,d]=day.split("-").map(Number);
  const first=new Date(Date.UTC(y,m-1-months,1));
  const max=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
  first.setUTCDate(Math.min(max,d));
  return first.toISOString().slice(0,10);
}

type HomeParams = { tool?: string; diary?: string; tomorrow?: string; preview?: string; view?: string; light?: string; day?: string; t?: string; drive?: string; charge?: string; place?: string; landscapeYear?: string; commandReplay?: string };

export default async function HomePage({ searchParams }: { searchParams: Promise<HomeParams> }) {
  const [sp, saved] = await Promise.all([searchParams, getSettings().catch(() => ({}) as Awaited<ReturnType<typeof getSettings>>)]);
  const timeline = Boolean(sp.day || sp.place || sp.drive || sp.charge || sp.t);
  const preferred = typeof saved.home_start_page === "string" ? saved.home_start_page : "today";
  const current = sp.view ?? (timeline ? "map" : sp.preview || sp.tomorrow || sp.diary ? "board" : preferred);
  let panel: ReactNode;
  if (current === "today") {
    const [car, last, notices, jar, pressures] = await Promise.all([
      loadCar().catch(() => null),
      getLatestCompletedDrive().catch(() => null),
      getAlerts().catch(() => []),
      cookies(),
      getSavedTirePressures().catch(() => null),
    ]);
    const [services, track] = await Promise.all([
      getService(car?.fallback.odometer ?? null).catch(() => []),
      last ? getTrack(last.id).catch(() => null) : null,
    ]);
    const readingLabel = car?.fallback.at ? new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    }).format(new Date(car.fallback.at)) : null;
    const departureLabel = last ? new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    }).format(last.start) : null;
    const service = [...services].sort((a, b) => b.used - a.used).find((item) => item.lastOn && item.dueText) ?? null;
    const alert = notices.find((notice) => notice.level === "warn") ?? (service && service.used >= 1
      ? { title: service.label, href: "/car/service" } : null);
    panel = <><TodayHome battery={car?.fallback.battery ?? null} range={car?.fallback.range ?? null} savedLabel={readingLabel}
      drive={last ? { id: last.id, departure: last.start.toISOString(), label: departureLabel ?? "", minutes: last.minutes, path: track ? routeThumbnail(track) : null } : null}
      service={service} alert={alert} pressures={pressures} units={jar.get("units")?.value === "bar" ? "bar" : "psi"} tireTool={sp.tool === "tires"} /><div className="mt-4"><KeyNumbers set="today" /></div></>;
  } else {
    panel = <ExistingHome sp={{ ...sp, view: current }} saved={saved} />;
  }
  return <section id="home-content" aria-label="Selected Home page" className="min-w-0">{panel}</section>;
}

async function ExistingHome({ sp, saved }: { sp: HomeParams; saved: Awaited<ReturnType<typeof getSettings>> }) {
  const now=today();
  if (isNewView(sp.view)) return <ViewHost name={sp.view} light={sp.light} landscapeYear={sp.landscapeYear} />;
  if (!sp.view && !sp.day && !sp.place && !sp.drive && !sp.charge && !sp.preview && !sp.tomorrow && isNewView((saved as { home_view?: unknown }).home_view)) return <ViewHost name={(saved as { home_view: NewViewName }).home_view} />;
  const wantsBoard=sp.view==="board" || (sp.view!=="map" && !sp.day && !sp.place && !sp.drive && !sp.charge && (saved.home_view==="board" || Boolean(sp.preview) || Boolean(sp.tomorrow)));
  if(!wantsBoard) {
    const [place,car,jumps,jar]=await Promise.all([getPlace().catch(()=>null),loadCar().catch(()=>null),timelineJumps().catch(()=>[]),cookies()]);
    const tile=pickTiles(saved);
    const id=Number(sp.drive ?? sp.charge);
    let day=typeof sp.day==="string" && validDay(sp.day) && sp.day<=now ? sp.day:now;
    if(!sp.day && Number.isSafeInteger(id) && id>0) {
      if(sp.drive) {
        const drive=(await getAllDrives().catch(()=>[])).find(d=>d.id===id);
        if(drive) day=localDay(drive.start);
      } else day=(await getCharges().catch(()=>[])).find(c=>c.id===id)?.day ?? day;
    }
    return <div className="grid min-w-0 gap-2">
      <h1 className="sr-only">Time Machine</h1>
      <TimeMachine key={`${day}:${sp.drive ?? ""}:${sp.charge ?? ""}:${sp.place ?? ""}:${sp.t ?? ""}`} today={now} initialDay={day}
        commandReplay={sp.commandReplay === "1"}
        initialPlace={typeof sp.place==="string"?sp.place:null} initialSeconds={sp.t && Number.isFinite(Number(sp.t)) ? Math.max(0, Math.min(86399, Number(sp.t))) : null} initialJump={Number.isSafeInteger(id)&&id>0?{id,kind:sp.drive?"drive":"charge"}:null}
        tiles={tile==="osm"?"local":tile} theme={jar.get("theme")?.value==="light"?"light":"dark"}
        fallback={place?.lat!=null&&place.lon!=null?{lat:place.lat,lon:place.lon,heading:place.heading}:null}
        battery={car?.fallback.battery ?? null} jumps={jumps} />
    </div>;
  }
  const moneyForBoard = async () => {
    const page = saved.home_motivation === false ? null : await getMoneyPage().catch(() => null);
    return { page, home: page?.home ?? await getHomeMoney() };
  };
  const [car, money, alerts, settingsR, openTrip, todayR, winter, odo, notes, jar, latestEarnings] = await Promise.allSettled([
    loadCar(),
    moneyForBoard(),
    getAlerts(),
    Promise.resolve(saved),
    getOpenTrip(),
    getToday(),
    getWinter(),
    getOdometer(),
    getNotes(3),
    cookies(),
    lastEntries("earnings", 1),
  ]);
  const settings = ok(settingsR) ?? {};
  const carD = ok(car);
  const boardMoney = ok(money);
  const m = boardMoney?.home;
  const motivation = boardMoney?.page ? await getMotivation(boardMoney.page).catch(() => null) : null;
  const carName = m && typeof m.inputs.settings.car_name === "string" ? m.inputs.settings.car_name : "Model 3 Premium";
  const tiles = pickTiles(settings);
  const theme = ok(jar)?.get("theme")?.value === "light" ? "light" : "dark";

  const story = await getStory(sp.diary).catch(() => null);
  const outage = await getOutageCard().catch(() => null);
  const checklist = await getChecklist().catch(() => null);
  const night = await (async () => {
    // Done this morning (Demo region time) and shown only until noon.
    const h = Number(new Date().toLocaleString("en-CA", { hour: "numeric", hour12: false, timeZone: TZ })) % 24;
    if (h >= 12) return null;
    const [row] = await recentNightShifts(1).catch(() => []);
    if (!row || row.status !== "done" || row.started_at.toLocaleDateString("en-CA", { timeZone: TZ }) !== now) return null;
    return { at: row.started_at.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit", timeZone: TZ }), items: row.items };
  })();
  const place = await getPlace().catch(() => ({ lat: null, lon: null, heading: null, name: null, address: null, at: null }));
  const todayD = ok(todayR);
  const w = ok(winter);
  const weather = await getWeatherStrip(
    w?.bands.map((b) => ({ band: b.band, rangeKm: b.rangeKm })) ?? [],
    w?.bestBand?.rangeKm ?? null,
  ).catch(() => null);
  const brief = await getBrief({ percent: carD?.fallback.battery ?? null, rangeKm: carD?.fallback.range ?? null }, weather).catch(() => null);
  const hour = Number(new Date().toLocaleString("en-CA", { hour: "numeric", hour12: false, timeZone: TZ }));
  // Evening only (5 p.m. to 4 a.m.): what tomorrow needs. Add ?tomorrow=1 to the address to look at it any time.
  const plan = hour >= 17 || hour < 4 || sp.tomorrow === "1" ? await getTomorrowPlan().catch(() => null) : null;
  const service = await getService(ok(odo)).catch(() => []);
  const noteRows = (ok(notes) ?? []).map((n) => ({
    id: n.id,
    body: n.body,
    when: n.at.toLocaleString("en-CA", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ }),
  }));
  const memories=(await Promise.all([[prior(now,1),"One month ago"],[prior(now,12),"One year ago"]]
    .map(async ([date,label])=>({date,label,exists:!!await getNote(dayId(date)).catch(()=>null)})))).filter(m=>m.exists);

  const layout = (settings.home_layout ?? {}) as { v?: number; order?: string[]; hidden?: string[]; smart?: boolean };
  const dateLine = new Date().toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric", timeZone: TZ });
  const compact = settings.home_hero === "compact";
  const sleepToday = await getSleepDays(1).then((r) => r[0] ?? null).catch(() => null);
  const nowMin = Number(new Date().toLocaleString("en-CA", { hour: "numeric", hour12: false, timeZone: TZ })) * 60 + Number(new Date().toLocaleString("en-CA", { minute: "numeric", timeZone: TZ }));
  const firstDrive = await usualFirstDriveMinutes().catch(() => null);
  // G3 (10): rated range scaled by how the car has really been used lately (kept between 0.6 and 1.4).
  const recentWh = await getDrives(addDaysStr(now, -30), now).then((r) => r.avgWh).catch(() => null);
  const ratedWh = carD?.efficiency ? carD.efficiency * 1000 : null;
  const rangeFactor = recentWh && ratedWh ? Math.max(0.6, Math.min(1.4, ratedWh / recentWh)) : 1;
  const ringYear = Number(now.slice(0, 4));
  const ring = await figure("year-ring").catch(() => null);
  const away = await awayDays().catch(() => new Set<string>());
  const dayOfMonth = Number(now.slice(8, 10));
  const prevMonth = new Date(Date.UTC(Number(now.slice(0, 4)), Number(now.slice(5, 7)) - 2, 15));
  const recapMonth = prevMonth.toISOString().slice(0, 7);
  const recapLabel = prevMonth.toLocaleDateString("en-CA", { month: "long", timeZone: "UTC" });
  const times = await getSourceTimes().catch(() => null);
  const usageAsOf = times ? newest(times.drive, times.charge, times.entry) : null;
  const cards: HomeCard[] = [
    {
      key: "battery",
      asOf: times?.position ?? null,
      label: "Battery and car",
      span: compact ? 7 : 12,
      locked: true,
      node: <div className="flex flex-col gap-4"><BatteryHero theatre={{ rate: m?.inputs.landlord ?? null, firstDrive, climateKw: typeof settings.warming_kw === "number" ? settings.warming_kw : 3, battery: carD?.fallback.battery ?? null, range: carD?.fallback.range ?? null }} moneyLine={m ? { text: `Car covers ${Math.round((m.goal.loan.payment > 0 ? m.goal.paceMonthly / m.goal.loan.payment : 0) * 100)}% of each ${fmtMoney(m.goal.loan.payment, false)} payment`, good: m.goal.paceMonthly >= m.goal.loan.payment } : null} todayKm={todayD?.km ?? null} tireAlert={{ on: settings.alert_tires !== false, lowBar: typeof settings.tpms_low_bar === "number" ? settings.tpms_low_bar : 2.6 }} hero={compact ? "compact" : "showroom"} carName={carName} efficiency={carD?.efficiency ?? null} lastCharge={carD?.lastCharge ?? null} preview={sp.preview === "charging"} twinPreview={sp.preview === "twin"} fallback={carD?.fallback ?? { battery: null, range: null, at: null, odometer: null }} lastSeen={carD?.lastSeen ?? null} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <AddEarningsButton today={now} className="w-full sm:w-auto" />
          <Btn asChild className="w-full sm:w-auto"><Link href="/money/playground">What if?</Link></Btn>
          {latestEarnings.status === "fulfilled" && <HomeLastEntry entry={latestEarnings.value[0] ?? null} />}
        </div>
      </div>,
    },
    { key: "motivation", label: "Tonight’s nudge", span: 12,
      node: motivation && (hour >= 12 || sp.preview === "motivation") ? <TonightNudge data={motivation} /> : null },
    { key: "night", label: "Night shift", span: 12, node: night ? <NightNote at={night.at} items={night.items} /> : null },
    { key: "checklist", label: "Season checklist", span: 6, node: checklist ? <SeasonChecklist c={checklist} /> : null },
    { key: "outage", label: "Outage report", span: 12, node: outage ? <OutageCardView o={outage} today={now} /> : null },
    { key: "diary", label: "The car's diary", span: 12,
      node: story && (story.diary || story.letter || story.bday) ? <StoryCard story={story} dayLabel={new Date(`${story.day}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })} /> : null },
    { key: "trip", label: "Live trip", span: 12, node: <TripCard trip={ok(openTrip)} /> },
    { key: "recap", label: "Monthly recap", span: 12, node: dayOfMonth <= 7 || sp.preview === "recap" ? <Link href={`/recap?month=${recapMonth}`} className="press flex min-h-14 items-center justify-between gap-3 rounded-[20px] border bg-surface-1 px-5 py-3 hover:bg-surface-2"><span><span className="t-headline block">Your {recapLabel}</span><span className="t-footnote text-text-2">A short story of the month, with a light trail.</span></span><span className="text-champagne">Watch</span></Link> : null },
    { key: "vitals", label: "Vital signs", span: 12, node: sleepToday ? <Card title="Vital signs" subtitle="The car's day, a heartbeat"><VitalSigns day={sleepToday.day} segments={sleepToday.segments} nowMin={nowMin} /></Card> : null },
    { key: "map", asOf: times?.position ?? null, label: "Where the car is", span: compact ? 5 : 7, node: <DiscreetPanel><LiveMapCard place={place} openTrip={ok(openTrip)} tiles={tiles} theme={theme} ring={{ rangeKm: carD?.fallback.range ?? null, factor: rangeFactor, whKm: recentWh }} /></DiscreetPanel> },
    { key: "today", asOf: usageAsOf, label: "Today", span: 5, node: todayD ? <TodayCard t={todayD} /> : null },
    { key: "rings", asOf: usageAsOf, label: "Daily rings", span: 5, node: todayD ? <DailyRings t={todayD} /> : null },
    {
      key: "attention",
      label: "Needs attention",
      span: plan ? 4 : 7,
      node: (
        <div className="flex flex-col gap-4">
          {alerts.status === "fulfilled" ? <AlertsStrip alerts={alerts.value} /> : <Problem what="alerts" reason={alerts.reason} />}

        </div>
      ),
    },
    { key: "chargeby", label: "Charge by", span: 4, node: <ChargeBy firstDrive={firstDrive} preview={sp.preview === "charging"} /> },
    { key: "weather", asOf: times?.weather ?? null, label: "Weather", span: plan ? 3 : 5, node: weather ? <WeatherCard w={weather} /> : null },
    { key: "tomorrow", label: "Tomorrow", span: 5, node: plan ? <TomorrowCard plan={plan} /> : null },
    { key: "money", asOf: usageAsOf, label: "Money", span: 12, node: m ? <div className="flex flex-col gap-3">
      <MoneyDials m={m} size={150} href="/money" />
      {motivation && <MotivationProgress data={motivation} />}
    </div> : <Problem what="money and goals" reason="not available" /> },
    { key: "month", asOf: usageAsOf, label: "This month", span: 12, node: m ? <MonthTiles m={m} /> : null },
    { key: "questions", label: "Questions", span: 6, node: <HomeQuestions questions={homeQuestions(settings.questions_preferences)} /> },
    { key:"memory", label:"On this day", span:6, node:<Card title="On this day">
      {memories.length?memories.map(m=><div key={m.date} className="flex items-center gap-3"><MiniTrail day={m.date} /><Link href={mindHref(dayId(m.date))} className="flex min-h-11 flex-1 items-center justify-between gap-3 text-champagne">{m.label}<span>{m.date}</span></Link></div>):<p>No matching day notes yet.</p>}
      <Link className="inline-flex min-h-11 items-center text-champagne" href="/mind">Open Digital mind</Link>
    </Card> },
    { key: "service", label: "Next service due", span: 6, node: <ServiceCard rows={service} /> },
    { key: "notes", label: "Notes", span: 3, node: <NotesCard notes={noteRows} /> },
    { key: "flow", label: "Energy flow", span: 3, node: <EnergyFlow climateKw={typeof settings.warming_kw === "number" ? settings.warming_kw : 3} /> },
    { key: "yearring", label: "Year ring", span: 6, node: ring ? <Card title={`${ringYear}, a tick a day`}><YearRing days={ring.map((d) => ({ ...d, away: away.has(d.day) }))} year={ringYear} /></Card> : null },
    { key:"highland",label:"Highland gallery",span:12,node:<HighlandGallery /> },
  ];

  return (
    <div className="flex flex-col gap-4">
      <AutoRefresh minutes={5} />
      <HomeBoard greeting={hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 18 ? "Good afternoon" : "Good evening"} smart={layout.smart === true} hour={hour} cards={cards} order={layout.v === 3 ? (layout.order ?? []) : []} hidden={[...(layout.hidden ?? []), ...(layout.order?.includes("yearring") ? [] : ["yearring"])]} title={dateLine} sub={brief ? (hour < 12 ? brief.full : brief.short) : null} />
    </div>
  );
}

function Problem({ what, reason }: { what: string; reason: unknown }) {
  console.error(`[home] ${what}:`, reason);
  return (
    <div role="alert" className="flex gap-3 rounded-[20px] bg-warn/14 px-4 py-3">
      <CircleAlert aria-hidden="true" className="mt-0.5 size-[18px] shrink-0 text-warn" />
      <p className="t-subhead">
        Couldn't load {what}: {reason instanceof Error ? reason.message : "unknown error"}. Check that the database container is running, then reload.
      </p>
    </div>
  );
}
