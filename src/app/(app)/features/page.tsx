import Link from "next/link";

import { branches, todayDestination } from "../_components/destinations";
import { FEATURES, FeatureCard } from "../_components/feature-list";

export const metadata = { title: "All features" };

/** Every page and tool in the Journal as small cards, grouped like the sidebar. Built from the same destination list, so new pages appear here by themselves. */
export default function FeaturesPage() {
  return <div className="flex flex-col gap-8">
    <header>
      <h1 className="t-large-title">All features</h1>
      <p className="t-subhead mt-1 text-text-2">Everything the Journal can do. Pick a card to open it.</p>
    </header>
    <section aria-labelledby="features-main">
      <h2 id="features-main" className="t-title-2 mb-3">Main features</h2>
      <div className="today-features">{FEATURES.map((f) => <FeatureCard key={f.href} {...f} />)}</div>
    </section>
    {branches.filter((b) => !("themes" in b)).map((branch) => {
      const Icon = branch.icon;
      const items = [...("overview" in branch && branch.overview ? [branch.overview] : []), ...branch.sections.flatMap((s) => s.items)]
        .filter((item, i, all) => all.findIndex((x) => x.href === item.href) === i && item.href !== todayDestination.href);
      return <section key={branch.title} aria-labelledby={`features-${branch.title}`}>
        <h2 id={`features-${branch.title}`} className="t-title-2 mb-3 flex items-center gap-2"><Icon className="size-6 text-[var(--accent)]" aria-hidden />{branch.title}</h2>
        <ul className="feature-tiles">
          {items.map((item) => <li key={item.href}>
            <Link href={item.href} className="feature-tile">
              <strong>{item.title}</strong>
              {item.description && <small>{item.description}</small>}
            </Link>
          </li>)}
        </ul>
      </section>;
    })}
    <p className="t-footnote text-text-2">Looks and colours are under <Link className="text-champagne" href="/settings/worlds">Themes</Link>.</p>
  </div>;
}
