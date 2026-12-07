import type { Metadata } from "next";

import { TouchesPanel } from "./panel";

export const metadata: Metadata = { title: "Touches" };

export default function TouchesPage() {
  return (
    <div className="grid gap-4">
      <h1 className="t-large-title">Touches</h1>
      <p className="t-subhead text-text-2">Small optional extras for how the dashboard looks. All are off until you switch them on, they never cover anything you tap, and they are gone the moment you switch them off. The choice is kept only in this browser.</p>
      <TouchesPanel />
    </div>
  );
}
