import type { Metadata } from "next";
import { cookies } from "next/headers";

import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { PageHeader } from "@/components/page-header";
import { windowStickerFacts } from "@/server/window-sticker";

export const metadata: Metadata = { title: "Window sticker" };
export const dynamic = "force-dynamic";

/**
 * Window sticker (work order 8, item 82, first version): a dealer-style label for the owner's own car, built only from recorded figures. No VIN, plate or address is printed.
 * Use the browser's Print (Ctrl P) for paper or a PDF; the label prints black on white.
 */
export default async function StickerPage() {
  const header = <PageHeader title="Window sticker" sub="An owner’s label made from your Journal records." />;
  if ((await cookies()).get("demo")?.value === "1") return <div className="grid gap-4">{header}<p>The window sticker is hidden in Demo.</p></div>;
  const rows = await windowStickerFacts();
  return (
    <div className="grid gap-4">
      <div className="print:hidden">
        {header}
      </div>
      <DiscreetPanel>
      <div className="flex flex-wrap justify-center gap-3 print:hidden">
        <a href="/api/print/sticker" className="inline-flex min-h-11 items-center text-champagne underline">Preview PDF</a>
        <a href="/api/print/sticker?download=1" className="inline-flex min-h-11 items-center text-champagne underline">Download PDF</a>
      </div>
      <article className="mx-auto w-full max-w-xl rounded-md border-4 border-black bg-white p-5 text-black print:border-2" aria-label="Window sticker">
        <header className="border-b-4 border-black pb-2 text-center">
          <p className="text-xs tracking-[0.3em] uppercase">Owner&apos;s label</p>
          <h2 className="text-3xl font-black tracking-tight">MODEL 3</h2>
          <p className="text-sm">Fictional vehicle specification</p>
        </header>
        <dl className="mt-3 grid gap-0">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-3 border-b border-black/30 py-1.5">
              <dt className="text-sm">{k}</dt>
              <dd className="text-right font-bold" data-private>
                {v}
              </dd>
            </div>
          ))}
        </dl>
        <footer className="mt-3 border-t-4 border-black pt-2 text-center text-xs">Figures are from this dashboard&apos;s own records and are not an official label. No VIN, plate or address is shown.</footer>
      </article>
      </DiscreetPanel>
    </div>
  );
}
