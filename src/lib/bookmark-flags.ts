/**
 * Time bookmarks as flags on time charts (Work Order 8, A2 item 11). A chart slot covers `span` days starting at its day;
 * its flag text joins the notes of every bookmark that falls inside it.
 */
const dayPlus = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function flagsForSlots(slots: { day: string; span: number }[], notes: ReadonlyMap<string, readonly string[]>): (string | undefined)[] {
  return slots.map(({ day, span }) => {
    const found: string[] = [];
    for (let i = 0; i < span; i++) found.push(...(notes.get(dayPlus(day, i)) ?? []));
    return found.length ? found.join("; ") : undefined;
  });
}

/** Chart slots for whole calendar months given as "YYYY-MM". */
export function monthSlots(months: readonly string[]): { day: string; span: number }[] {
  return months.map((m) => {
    const [y, mo] = m.split("-").map(Number);
    return { day: `${m}-01`, span: new Date(Date.UTC(y, mo, 0)).getUTCDate() };
  });
}

/** First and last day a set of slots covers, for one database read. */
export function slotRange(slots: { day: string; span: number }[]): { from: string; to: string } | null {
  if (!slots.length) return null;
  const days = slots.flatMap((s) => [s.day, dayPlus(s.day, Math.max(0, s.span - 1))]).sort();
  return { from: days[0], to: days[days.length - 1] };
}
