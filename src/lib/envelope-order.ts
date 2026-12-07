/** Keep the saved order of known entries, then append new ones in their usual order. */
export function orderEnvelopes<T extends { id: number }>(entries: readonly T[], preferred: readonly number[]): T[] {
  const remaining = new Map(entries.map((entry) => [entry.id, entry]));
  const ordered: T[] = [];
  for (const id of preferred) {
    const entry = remaining.get(id);
    if (entry) { ordered.push(entry); remaining.delete(id); }
  }
  return [...ordered, ...remaining.values()];
}
