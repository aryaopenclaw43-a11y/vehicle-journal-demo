const AWARDS = Array.from({ length: 12 }, (_, index) => `award-${String(index + 1).padStart(2, "0")}`);

export function MedalShelf() {
  return (
    <figure className="mt-4 rounded-2xl border bg-surface-1 p-3">
      <div aria-hidden="true" className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {AWARDS.map((award) => (
          // biome-ignore lint/performance/noImgElement: small same-origin decorative WebP cutouts
          <img key={award} src={`/views/garage/awards/${award}-160.webp`} loading="lazy" decoding="async" alt="" width={48} height={48} className="size-full aspect-square object-contain" />
        ))}
      </div>
      <figcaption className="t-footnote pt-2 text-text-2">Medal and trophy illustrations.</figcaption>
    </figure>
  );
}
