"use client";

import Link from "next/link";

import { useDiscreet } from "@/lib/motion-pref";

const PRINTS = [
  { name: "Resale binder", description: "Battery health, charging mix, service and software history. PDF.", href: "/api/binder" },
  { name: "Year book", description: "A one-page recap of the recorded year. The PDF may include drive photos.", href: "/api/yearbook" },
];

const TEMPLATES = [
  { kind: "calendar", name: "Wall calendar", description: "US Letter, 12 pages. Next year’s months with car photos and Journal illustrations." },
  { kind: "service", name: "Service visit sheet", description: "US Letter, one page. Recent owner notes and open service items." },
  { kind: "listing", name: "For-sale listing", description: "US Letter, one page. A listing draft from the car’s recorded history." },
] as const;

export function PrintDownloads({ charges }: { charges: { id: number; day: string; kwh: number }[] }) {
  const discreet = useDiscreet();
  return (
    <section aria-labelledby="print-records-title" className="rounded-2xl border bg-surface-1 p-5">
      <h2 id="print-records-title" className="t-headline">Record exports</h2>
      {discreet ? <p className="mt-2 text-text-2">Record exports are hidden while Privacy or Demo is on.</p> :
        <ul className="mt-2 grid gap-3" data-private>
          {TEMPLATES.map((template) => <li className="border-b pb-3" key={template.kind}>
            <p className="font-medium">{template.name}</p><p className="text-sm text-text-2">{template.description}</p>
            <div className="flex flex-wrap gap-x-4">
              <a href={`/api/print/${template.kind}`} className="inline-flex min-h-11 items-center text-champagne">Preview {template.name}</a>
              <a href={`/api/print/${template.kind}?download=1`} className="inline-flex min-h-11 items-center text-champagne">Download PDF</a>
            </div>
          </li>)}
          <li className="border-b pb-3">
            <p className="font-medium">Charging session receipt</p>
            <p className="text-sm text-text-2">US Letter, one page. Choose a recent recorded session.</p>
            {charges.length ? <form action="/api/print/charge" className="mt-2 flex flex-wrap items-end gap-2">
              <label className="grid gap-1">Charge session<select name="id" defaultValue="" required className="min-h-11 rounded-xl border bg-surface-2 px-2">
                <option value="" disabled>Choose a session</option>
                {charges.map((charge) => <option key={charge.id} value={charge.id}>{charge.day} · {charge.kwh.toFixed(1)} kWh · #{charge.id}</option>)}
              </select></label>
              <button type="submit" className="min-h-11 rounded-xl border px-3">Preview receipt</button>
              <button type="submit" name="download" value="1" className="min-h-11 rounded-xl border px-3">Download PDF</button>
            </form> : <p className="mt-2 text-sm">No completed charging sessions are available.</p>}
          </li>
          <li className="border-b pb-3"><Link href="/drives/road-trips" className="inline-flex min-h-11 items-center text-champagne">Open printable mission debriefs</Link></li>
          {PRINTS.map((item) => <li className="border-b pb-3" key={item.href}>
            <p className="font-medium">{item.name}</p><p className="text-sm text-text-2">{item.description}</p>
            <a href={item.href} className="inline-flex min-h-11 items-center text-champagne">Download {item.name}</a>
          </li>)}
          <li><p className="font-medium">Accountant pack</p><p className="text-sm text-text-2">Choose a tax year before downloading the ZIP.</p>
            <Link href="/trips/earnings/tax" className="inline-flex min-h-11 items-center text-champagne">Open tax summary</Link>
          </li>
        </ul>}
    </section>
  );
}
