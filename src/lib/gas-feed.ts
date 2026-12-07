const MONTHS: Record<string, string> = {
  Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06",
  Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12",
};

/** Weekly prices in the NRCan feed, oldest first. */
export function parseGasFeed(xml: string) {
  const rows: { day: string; price: number }[] = [];
  for (const item of xml.split("<item>").slice(1)) {
    const price = Number(item.match(/<description>\s*\$?([\d.]+)\s*<\/description>/)?.[1]);
    const date = item.match(/<pubDate>\s*\w{3},\s*(\d{1,2})\s+(\w{3})\s+(\d{4})/);
    if (!date || !MONTHS[date[2]] || !Number.isFinite(price) || price < 0.5 || price > 4) continue;
    rows.push({ day: `${date[3]}-${MONTHS[date[2]]}-${date[1].padStart(2, "0")}`, price });
  }
  return rows.sort((a, b) => a.day.localeCompare(b.day));
}
