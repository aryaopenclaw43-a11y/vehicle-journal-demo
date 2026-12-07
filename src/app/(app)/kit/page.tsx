import type { Metadata } from "next";

import { KitDemo } from "./_demo";

export const metadata: Metadata = { title: "Kit preview" };
export const dynamic = "force-dynamic";

// Working preview of every kit component (Phase 2). Not linked from the menu; removed or hidden in Phase 3.
export default function KitPage() {
  return <KitDemo />;
}
