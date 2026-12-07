export default function LoadingMap() {
  return (
    <div role="status" aria-label="Loading map" className="flex flex-col gap-4">
      <div aria-hidden="true" className="shimmer h-10 w-48 rounded-xl" />
      <div aria-hidden="true" className="shimmer h-[calc(100dvh-9rem)] min-h-[420px] rounded-[20px] border bg-surface-1 md:h-[calc(100dvh-8rem)]" />
    </div>
  );
}
