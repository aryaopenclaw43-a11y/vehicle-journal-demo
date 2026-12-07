import { StudioCar } from "@/components/views/studio-car";

export function HighlandGallery() {
  return (
    <section aria-labelledby="highland-label" className="overflow-hidden rounded-[24px] border bg-surface-1">
      <div className="relative aspect-video max-h-96 bg-black">
        <StudioCar />
      </div>
      <div className="p-5">
        <h2 id="highland-label" className="t-title-2">Demo vehicle gallery</h2>
        <p className="mt-1 text-text-2">Illustration of a fictional electric car.</p>
      </div>
    </section>
  );
}
