// What's new: a plain-words list, newest first. Every phase appends one entry (see the playbook, end-of-phase routine).
// `id` is unique and sortable; the sidebar logo shows a dot until the page has been opened since the newest id.

export type WhatsNewEntry = { id: string; date: string; title: string; items: { text: string; href: string }[] };

export const WHATS_NEW: WhatsNewEntry[] = [{
  id: "public-demo-1",
  date: "2030-01-01",
  title: "Vehicle Journal Demo",
  items: [{ text: "Explore a fictional vehicle's drives, charges and running costs.", href: "/" }],
}];

export const NEWEST_ID = WHATS_NEW[0].id;
