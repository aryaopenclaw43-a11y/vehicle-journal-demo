import Link from "next/link";
import { cookies } from "next/headers";

import { getCharges } from "@/server/journal-data";

import { PrintDownloads } from "./print-downloads";

export default async function PrintShop() {
  const jar = await cookies();
  const charges = jar.get("demo")?.value === "1" ? [] : (await getCharges().catch(() => [])).slice(-50).reverse().map((charge) => ({
    id: charge.id, day: charge.day, kwh: charge.used,
  }));
  return (
    <div className="mx-auto grid max-w-3xl gap-4">
      <header><h1 className="t-serif text-4xl">Print Shop</h1><p className="mt-2 text-text-2">Open the Journal’s existing printable pages and downloads.</p></header>
      <section className="rounded-2xl border bg-surface-1 p-5">
        <h2 className="t-headline">Monthly film posters</h2>
        <p className="mt-1 text-text-2">Choose a recorded month and download its poster as a PNG.</p>
        <Link className="mt-2 inline-flex min-h-11 items-center rounded-full border px-4" href="/gallery/film-posters">Browse film posters</Link>
      </section>
      <section className="rounded-2xl border bg-surface-1 p-5">
        <h2 className="t-headline">Window sticker</h2>
        <p className="mt-1 text-text-2">A preview of the car’s recorded figures, ready to print from your browser.</p>
        <Link className="mt-2 inline-flex min-h-11 items-center rounded-full border px-4" href="/car/sticker">Preview window sticker</Link>
      </section>
      <section className="rounded-2xl border bg-surface-1 p-5">
        <h2 className="t-headline">Front Page editions</h2>
        <p className="mt-1 text-text-2">Saved morning and evening editions, and reconstructed back issues. Open one and use Print or save as PDF.</p>
        <Link className="mt-2 inline-flex min-h-11 items-center rounded-full border px-4" href="/front-page/archive">Open the Front Page archive</Link>
      </section>
      <section className="rounded-2xl border bg-surface-1 p-5">
        <h2 className="t-headline">Postcard of the day</h2>
        <Link className="mt-2 inline-flex min-h-11 items-center rounded-full border px-4" href="/print/postcard">Make a postcard</Link>
      </section>
      <PrintDownloads charges={charges} />
    </div>
  );
}
