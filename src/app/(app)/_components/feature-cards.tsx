"use client";

import Link from "next/link";
import { LayoutGrid } from "lucide-react";

import { useHiddenViews } from "@/lib/touches";

import { destinations } from "./destinations";
import { FEATURES, FeatureCard } from "./feature-list";

export function HomeFeatures() {
  const hidden = useHiddenViews();
  const shown = FEATURES.filter((f) => !f.view || !hidden.includes(f.view));
  return <section aria-labelledby="home-features">
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <h2 id="home-features" className="t-serif today-explore-title">Everything in the Journal</h2>
      <Link href="/features" className="inline-flex min-h-11 shrink-0 items-center text-sm text-champagne">See all {destinations.length} features</Link>
    </div>
    <div className="today-features">
      {shown.map((f) => <FeatureCard key={f.href} {...f} />)}
      <Link href="/features" className="today-explore today-explore-all rounded-[18px] border">
        <LayoutGrid className="today-explore-art" aria-hidden />
        <span><LayoutGrid size={18} aria-hidden /> Every feature</span>
      </Link>
    </div>
  </section>;
}
