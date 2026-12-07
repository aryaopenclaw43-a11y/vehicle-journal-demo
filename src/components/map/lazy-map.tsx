"use client";

import dynamic from "next/dynamic";

// MapLibre is large, so it loads only on pages that show a map.
export const LazyMap = dynamic(() => import("./journal-map"), {
  ssr: false,
  loading: () => <div className="shimmer h-full w-full rounded-[12px]" aria-hidden="true" />,
});
