import { ImageResponse } from "next/og";

import { ICON_DATA_URI, ICON_SVG } from "@/components/app-icon";

const SEASON_MARKS = {
  "season-winter": '<path stroke="#b9e6fb" d="M49 7v16m-7-12 14 8m-14 0 14-8"/>',
  "season-spring": '<path stroke="#8ed4a0" d="M49 22v-8m0 4c-5 0-7-3-7-6 4 0 7 2 7 6zm0-3c0-4 3-6 7-6 0 4-3 6-7 6z"/>',
  "season-summer": '<circle cx="49" cy="15" r="4" stroke="#f6d477"/><path stroke="#f6d477" d="M49 7v2m0 12v2m-8-8h2m12 0h2m-14-6 2 2m8 8 2 2m-12 0 2-2m8-8 2-2"/>',
  "season-autumn": '<path stroke="#f0a378" d="M42 22c10-2 14-6 14-14-8 0-13 4-12 11m-2 3 9-9"/>',
} as const;

// PNG icons for the web-app manifest (192 and 512 px).
export async function GET(_: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = (await params).size;
  if (Object.hasOwn(SEASON_MARKS, size)) {
    const mark = SEASON_MARKS[size as keyof typeof SEASON_MARKS];
    return new Response(ICON_SVG.replace("</g></svg>", `${mark}</g></svg>`), {
      headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" },
    });
  }
  const n = size === "192" ? 192 : 512;
  // Maskable: the picture sits inside the middle 80% on a solid background, so round or squircle masks never cut it.
  if (size === "maskable") {
    return new ImageResponse(
      <div style={{ width: n, height: n, display: "flex", alignItems: "center", justifyContent: "center", background: "#0c0d0f" }}>
        {/* biome-ignore lint/performance/noImgElement: ImageResponse renders plain elements */}
        <img src={ICON_DATA_URI} width={Math.round(n * 0.7)} height={Math.round(n * 0.7)} alt="" />
      </div>,
      { width: n, height: n },
    );
  }
  return new ImageResponse(
    // biome-ignore lint/performance/noImgElement: ImageResponse renders plain elements
    <img src={ICON_DATA_URI} width={n} height={n} alt="" />,
    { width: n, height: n },
  );
}
