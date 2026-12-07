import type { Metadata } from "next";

import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { PageHeader } from "@/components/page-header";

import { HouseRulesPanel } from "./panel";

export const metadata: Metadata = { title: "House rules" };

export default function HouseRulesPage() {
  return <div className="grid max-w-3xl gap-4">
    <PageHeader title="House rules" sub="Choose what the Journal should show when a condition is met." />
    <DiscreetPanel><HouseRulesPanel /></DiscreetPanel>
  </div>;
}
