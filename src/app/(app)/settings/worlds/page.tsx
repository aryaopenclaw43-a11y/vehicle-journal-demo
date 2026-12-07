import type { Metadata } from "next";

import { WorldsPanel } from "./panel";

export const metadata: Metadata = { title: "Dashboard themes" };

export default function WorldsPage() {
  return (
    <div className="grid gap-4">
      <h1 className="t-large-title">Dashboard themes</h1>
      <p className="t-subhead text-text-2">Choose the artwork and colours for this browser. You can also use Theme at the top of any page.</p>
      <WorldsPanel />
    </div>
  );
}
