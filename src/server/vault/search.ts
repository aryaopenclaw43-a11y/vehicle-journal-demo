import "server-only";

import { getNote, noteIds } from "./files";

type Indexed = { id: string; title: string; kind: string; text: string; links: string[] };
const shared = globalThis as typeof globalThis & {
  journalVaultSearch?: { until: number; index: Promise<Indexed[]> };
};
export function invalidateVaultSearch() {
  shared.journalVaultSearch = undefined;
}

async function index() {
  const ids = await noteIds();
  const result: Indexed[] = [];
  for (let i = 0; i < ids.length; i += 24) {
    const batch = await Promise.all(ids.slice(i, i + 24).map((id) => getNote(id).catch(() => null)));
    for (const n of batch)
      if (n)
        result.push({
          id: n.id,
          title: n.title,
          kind: n.kind,
          text: `${n.title}\n${n.body}\n${n.mine ?? ""}`.toLowerCase(),
          links: [...n.raw.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map((m) => m[1]),
        });
  }
  return result;
}

const getIndex = () => {
  const cached = shared.journalVaultSearch;
  if (cached && cached.until >= Date.now()) return cached.index;
  const next = { until: Date.now() + 30_000, index: index() };
  shared.journalVaultSearch = next;
  return next.index;
};

export async function searchVault(query: string, limit = 80) {
  const words = query.trim().toLowerCase().slice(0, 240).split(/\s+/).filter(Boolean).slice(0, 12);
  if (!words.length) return [];
  return (await getIndex())
    .filter((n) => words.every((w) => n.text.includes(w)))
    .sort(
      (a, b) =>
        Number(words.every((w) => b.title.toLowerCase().includes(w))) -
        Number(words.every((w) => a.title.toLowerCase().includes(w))),
    )
    .slice(0, limit)
    .map(({ id, title, kind }) => ({ id, title, kind }));
}

export async function backlinks(id: string) {
  return (await getIndex()).filter((n) => n.id !== id && n.links.includes(id)).map(({ id, title }) => ({ id, title }));
}
