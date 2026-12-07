import type { Metadata } from "next";

import { SimplePanel } from "./panel";

export const metadata: Metadata = { title: "Simple mode" };

export default function SimpleModePage() {
  return (
    <div className="grid gap-4">
      <h1 className="t-large-title">Simple mode</h1>
      <p className="t-subhead text-text-2">Every optional extra in one list, with a switch each. "Simple" hides all the optional views and Touches and keeps the core pages (Home, Map, Board, Drives, Money, Car, Settings). "Everything" brings the views back. Your choice is remembered in this browser only.</p>
      <SimplePanel />
    </div>
  );
}
