// A small gallery of generated pictures that sit under a view: lazy images with real captions. The pictures are illustrations (generated, generic Highland), never records.
export type StripPicture = {
  src: string;
  alt: string;
  caption: string;
  widths?: readonly [number, number];
  contain?: boolean;
};

export function PictureStrip({ pictures, eager = false }: { pictures: readonly StripPicture[]; eager?: boolean }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {pictures.map((p) => {
        const [large, small] = p.widths ?? [1920, 960];
        return (
          <li key={p.src}>
            <figure className="overflow-hidden rounded-2xl border bg-black">
              {/* biome-ignore lint/performance/noImgElement: local, fixed-size generated stills */}
              <img
                src={`${p.src}-${large}.webp`}
                srcSet={`${p.src}-${small}.webp ${small}w, ${p.src}-${large}.webp ${large}w`}
                sizes="(min-width: 640px) 50vw, 100vw"
                alt={p.alt}
                loading={eager ? "eager" : "lazy"}
                decoding="async"
                width={large}
                height={Math.round((large * 9) / 16)}
                className={p.contain ? "aspect-video w-full object-contain" : "aspect-video w-full object-cover"}
              />
              <figcaption className="t-footnote px-3 py-2 text-white/85">{p.caption}</figcaption>
            </figure>
          </li>
        );
      })}
    </ul>
  );
}
