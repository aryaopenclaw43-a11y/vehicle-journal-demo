import { ImageResponse } from "next/og";

import { ICON_DATA_URI } from "@/components/app-icon";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    // biome-ignore lint/performance/noImgElement: ImageResponse renders plain elements
    <img src={ICON_DATA_URI} width={180} height={180} alt="" />,
    size,
  );
}
