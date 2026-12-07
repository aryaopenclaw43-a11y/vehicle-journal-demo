export function StudioCar() {
  return (
    // biome-ignore lint/performance/noImgElement: the generated demo still is already optimized.
    <img
      src="/scenes/demo-1536.webp"
      srcSet="/scenes/demo-960.webp 960w, /scenes/demo-1536.webp 1536w"
      sizes="(max-width: 768px) 100vw, 960px"
      alt="Illustration of a blue electric car in an empty parking deck"
      className="absolute inset-0 size-full object-cover"
    />
  );
}
