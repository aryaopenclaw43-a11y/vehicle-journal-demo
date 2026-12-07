"use client";

import { useState } from "react";

import { Bell, Car, Gauge, Zap } from "lucide-react";
import { toast } from "@/lib/toast";

import {
  Btn,
  Card,
  DatePicker,
  Disclosure,
  EditValueButton,
  EmptyState,
  ErrorCard,
  InfoButton,
  KSlider,
  List,
  NumberField,
  ProgressBar,
  RingGauge,
  Row,
  RowMenu,
  Segmented,
  SelectMenu,
  SkeletonCard,
  Sparkline,
  Stat,
  Switch,
  TextField,
} from "@/components/kit";

const CALCS = [
  ...["Monthly payment", "Time to pay off", "Pay extra", "Lump sum"].map((l) => ({
    value: l,
    label: l,
    group: "Loan",
  })),
  ...["Pocket or side account", "Uber needed", "Put aside", "Split"].map((l) => ({
    value: l,
    label: l,
    group: "Uber and side account",
  })),
  ...["Paid off and earned back", "Gas saved", "Cost per km"].map((l) => ({ value: l, label: l, group: "Car costs" })),
];

export function KitDemo() {
  const [seg, setSeg] = useState("week");
  const [tag, setTag] = useState("uber");
  const [on, setOn] = useState(true);
  const [date, setDate] = useState("2026-11-13");
  const [calc, setCalc] = useState("Monthly payment");
  const [km, setKm] = useState(100);
  const [err, setErr] = useState(false);
  const spark = [3, 5, 4, 8, 7, 11, 9, 14, 13, 17];
  return (
    <div className="flex flex-col gap-8">
      <h1 className="t-large-title">Kit preview</h1>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Paid off"
          value="$8,145"
          note="22% of $36,800"
          progress={{ value: 0.22, milestones: [{ at: 0.5 }] }}
          href="/money"
          info={
            <InfoButton
              title="Paid off"
              changeHref="/settings"
              graphic={<ProgressBar value={0.22} label="Paid off" />}
              math={[
                { label: "Sample down payment", value: "$6,300" },
                { op: "+", label: "3 sample payments of $615", value: "$1,845" },
                { op: "=", label: "Paid off", value: "$8,145" },
              ]}
            >
              <p>The fictional down payment plus three sample loan payments.</p>
            </InfoButton>
          }
        />
        <Stat label="Driven" value="864" unit="km" note="Sample month" spark={spark} />
        <Stat label="Car covers" value="41" unit="%" tone="warn" note="of each $615 payment" />
        <Stat label="The jar" value="-$216" tone="bad" note="FSD: not yet" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card
          variant="hero"
          title="Hero card"
          subtitle="Radius 28"
          info={<InfoButton title="Battery and range">Rated range is what the car shows at this charge.</InfoButton>}
        >
          <div className="flex flex-wrap items-center gap-6">
            <RingGauge percent={68} limit={80} label="Battery 68%" size={160}>
              <span className="t-title-1 figure">
                68<span className="unit">%</span>
              </span>
            </RingGauge>
            <RingGauge percent={62} charging size={96} stroke={9} label="Charging 62%">
              <span className="t-headline figure">62%</span>
            </RingGauge>
            <RingGauge percent={8} size={96} stroke={9} label="Low 8%">
              <span className="t-headline figure">8%</span>
            </RingGauge>
          </div>
        </Card>
        <Card title="Attention" subtitle="Tinted rows" variant="tinted" tone="warn">
          <p className="t-subhead">All four tires 37 psi, should be 42</p>
        </Card>
        <Card title="Card that links" href="/money" footer={<Btn variant="plain">Footer action</Btn>}>
          <p className="t-subhead text-text-2">Whole card is a link. Press scales to 0.97.</p>
        </Card>
        <Card title="Sparkline and bar">
          <Sparkline values={spark} label="Daily km" tone="good" />
          <ProgressBar
            className="mt-4"
            value={0.62}
            tone="good"
            label="Example"
            milestones={[
              { at: 0.25, label: "$5k" },
              { at: 0.5, label: "$10k" },
            ]}
          />
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Btn variant="primary">Add earnings</Btn>
        <Btn>Secondary</Btn>
        <Btn variant="plain">Plain</Btn>
        <Btn variant="destructive">Destructive</Btn>
        <Btn variant="primary" disabled>
          Disabled
        </Btn>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <Segmented
            label="Period"
            value={seg}
            onChange={setSeg}
            options={[
              { value: "today", label: "Today" },
              { value: "2d", label: "2 days" },
              { value: "week", label: "Week" },
              { value: "month", label: "Month" },
            ]}
          />
          <Segmented
            label="Tag"
            value={tag}
            onChange={setTag}
            tint={(v) => (v === "uber" ? "var(--info)" : v === "family" ? "var(--family)" : "var(--text-2)")}
            options={[
              { value: "uber", label: "Uber" },
              { value: "family", label: "Family" },
              { value: "personal", label: "Personal" },
            ]}
          />
          <div className="flex flex-wrap items-center gap-3">
            <SelectMenu label="Calculation" value={calc} onChange={setCalc} options={CALCS} />
            <SelectMenu
              label="Compare with"
              value="civic"
              onChange={() => { /* This kit example has no persisted action. */ }}
              options={[
                { value: "civic", label: "Civic Hybrid" },
                { value: "rav4", label: "RAV4 Hybrid" },
              ]}
            />
          </div>
          <TextField label="Text field" placeholder="Label above, 44 px high" />
          <NumberField label="Amount" unit="$" defaultValue="120" help="Numeric keyboard on phones." />
          <TextField label="With an error" error="Pick a number between 0 and 10." defaultValue="99" />
          <DatePicker label="Date" value={date} onChange={setDate} />
        </div>

        <div className="flex flex-col gap-4">
          <List heading="Alerts" footer="Changes save immediately.">
            <Row
              icon={Bell}
              tone="warn"
              label="Tire pressure alert"
              right={
                <Switch
                  checked={on}
                  onCheckedChange={(v) => {
                    setOn(v);
                    toast.success("Saved");
                  }}
                  aria-label="Tire pressure alert"
                />
              }
            />
            <Row
              icon={Car}
              tone="info"
              label="Pay the car off in"
              value={<EditValueButton display="5 years" setting="plan_years" value={5} />}
              chevron={false}
            />
            <Row
              icon={Zap}
              tone="good"
              label="Landlord price"
              sub="since 1 Jan 2026"
              value="$0.18"
              href="/charging"
            />
            <Row icon={Gauge} label="Selected row" sub="Second line makes it 52 px" selected onClick={() => { /* This kit example has no persisted action. */ }} />
            <Row
              label="Entry"
              sub="Row with a … menu"
              right={<RowMenu label="this entry" onEdit={() => toast("Edit")} onDelete={() => toast("Deleted")} />}
            />
          </List>
          <Card title="Slider">
            <p className="t-title-1 figure mb-1">
              {km.toLocaleString("en-CA")}
              <span className="unit ml-1">km</span>
            </p>
            <KSlider
              label="Distance"
              value={km}
              onChange={setKm}
              min={0}
              max={200}
              step={5}
              presets={[
                { label: "50", value: 50 },
                { label: "100", value: 100 },
                { label: "160 warranty", value: 160 },
              ]}
            />
          </Card>
          <Card>
            <Disclosure label="Earlier prices (16)">
              <p className="t-subhead pb-2 text-text-2">Detail that is not an explanation. Height animates open.</p>
            </Disclosure>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Not yet">
          <EmptyState>Needs 6 months of readings. Ready in February 2027.</EmptyState>
        </Card>
        <SkeletonCard />
        {err ? (
          <ErrorCard onRetry={() => setErr(false)}>Check that the database container is running.</ErrorCard>
        ) : (
          <Btn onClick={() => setErr(true)}>Show error card</Btn>
        )}
      </div>
    </div>
  );
}
