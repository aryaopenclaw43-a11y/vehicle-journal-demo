import "server-only";

import { read } from "../db";
import { getAllDrives, localDay } from "../drive-data";
import {
  chargeCost,
  getCharges,
  getCostBook,
  getEarnings,
  getExpenses,
  getHomeEnergy,
  getPrices,
  today,
  TZ,
} from "../journal-data";
import { getMonthReport } from "../money-extra";
import { attachmentBody, attachments } from "./attachments";
import { atomic, dayId, mindHref, type Note, placeId, readVault, slug, upsertNote, vaultWrite, wiki } from "./files";
import { invalidateVaultSearch } from "./search";

const clock = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const name = (s: string | null) => s?.split(",")[0]?.trim() || null;
const num = (n: number) => n.toFixed(2);
const link = (title: string, href: string) => `[${title}](${href})`;
const statusFile = "_journal-export.json";

export async function vaultStatus() {
  const data = await readVault(statusFile);
  return data ? (JSON.parse(data.toString("utf8")) as { at: string; count: number }) : null;
}

let working: ReturnType<typeof rebuild> | null = null;
export function rebuildVault() {
  if (working) return working;
  working = rebuild().finally(() => {
    working = null;
  });
  return working;
}

async function rebuild() {
  const [drives, charges, earnings, expenses, homeEnergy, notes, driveNotes, photos, prices, costs] = await Promise.all(
    [
      getAllDrives(),
      getCharges(),
      getEarnings(),
      getExpenses(),
      getHomeEnergy(),
      read<{ id: number; at: Date; body: string }>("select id,created_at as at,body from journal.notes order by id"),
      read<{ drive_id: number; body: string }>("select drive_id,body from journal.drive_notes"),
      read<{ kind: string; ref: number; filename: string }>(
        "select 'drive' as kind,drive_id as ref,filename from journal.drive_photos union all select 'expense',expense_id,filename from journal.expense_photos order by filename",
      ),
      getPrices(),
      getCostBook(),
    ],
  );
  const catalog = new Map<string, Note>();
  const related = new Map<string, Set<string>>();
  const save = (note: Note) => {
    catalog.set(note.id, note);
    return note.id;
  };
  function connect(a: string, b: string) {
    for (const [x, y] of [
      [a, b],
      [b, a],
    ]) {
      const set = related.get(x) ?? new Set<string>();
      if (x !== y) set.add(y);
      related.set(x, set);
    }
  }
  function ensureDay(date: string) {
    const id = dayId(date);
    if (!catalog.has(id)) save({ id, kind: "day", title: date, date, body: "" });
    return id;
  }
  function ensurePlace(place: string | null) {
    if (!place) return null;
    const id = placeId(place);
    if (!catalog.has(id)) save({ id, kind: "place", title: place, body: "" });
    return id;
  }
  const photoLinks = (kind: string, id: number) =>
    photos
      .filter((p) => p.kind === kind && p.ref === id)
      .map((p, i) => link(`Photo ${i + 1}`, `/api/photos/${kind}/${p.filename}`))
      .join("\n");
  const noteByDrive = new Map(driveNotes.map((n) => [n.drive_id, n.body]));
  const days = new Map<string, { km: number; energy: number; drives: number; charges: number }>();
  const getDay = (date: string) => {
    const entry = days.get(date) ?? { km: 0, energy: 0, drives: 0, charges: 0 };
    days.set(date, entry);
    return entry;
  };
  for (const d of [...drives].reverse()) {
    const date = localDay(d.start);
    const title = `${date} ${clock.format(d.start)} ${d.from ?? "Unknown origin"} to ${d.to ?? "Unknown destination"}`;
    const id = save({
      id: `Drives/${date.slice(0, 4)}/${date} ${clock.format(d.start).replace(":", "")} ${slug(`${d.from ?? "Unknown"} to ${d.to ?? "Unknown"}`)} ${d.id}`,
      date,
      title,
      kind: "drive",
      fields: { drive_id: d.id, distance_km: d.km },
      body: [
        `Distance (km):: ${num(d.km)}`,
        `Duration (min):: ${d.minutes}`,
        d.tag ? `Tag:: ${d.tag}` : "",
        noteByDrive.get(d.id) ?? "",
        photoLinks("drive", d.id),
        link("Open drive", `/drives/${d.id}`),
      ]
        .filter(Boolean)
        .join("\n\n"),
    });
    connect(id, ensureDay(date));
    for (const place of [name(d.from), name(d.to)]) {
      const p = ensurePlace(place);
      if (p) connect(id, p);
    }
    if (d.tag) {
      const tag = save({ id: `Tags/${slug(d.tag)}`, kind: "tag", title: d.tag, body: "" });
      connect(id, tag);
    }
    getDay(date).km += d.km;
    getDay(date).drives++;
  }
  for (const c of charges) {
    const place = c.atHome ? "Home" : name(c.place);
    const date = c.day;
    const id = save({
      id: `Charges/${date.slice(0, 4)}/${date} ${clock.format(c.start).replace(":", "")} ${slug(place ?? "Unknown")} ${c.id}`,
      title: `${date} charging at ${place ?? "an unknown place"}`,
      date,
      kind: "charge",
      fields: { charge_id: c.id, energy_kwh: c.added },
      body: `Battery energy (kWh):: ${num(c.added)}\n\nWall energy (kWh):: ${num(c.used)}\n\nCost (CAD):: ${num(chargeCost(c, prices, costs).cost)}\n\n${link("Open charge", `/charging/${c.id}`)}`,
    });
    const p = ensurePlace(place);
    if (p) connect(id, p);
    connect(id, ensureDay(date));
    getDay(date).energy += c.added;
    getDay(date).charges++;
  }
  function money(key: string, date: string, title: string, body: string) {
    const id = save({
      id: `Money/${date.slice(0, 4)}/${date} ${slug(title)} ${key}`,
      date,
      title,
      kind: "money",
      body,
    });
    connect(id, ensureDay(date));
  }
  for (const e of earnings)
    money(
      `earnings-${e.id}`,
      e.end,
      "Uber earnings",
      `Period: ${e.start} to ${e.end}\n\nEarnings (CAD):: ${num(e.amount)}\n\nTips (CAD):: ${num(e.tips)}\n\n${e.note ?? ""}`,
    );
  for (const e of expenses)
    money(
      `expense-${e.id}`,
      e.day,
      e.category,
      `Expense (CAD):: ${num(e.amount)}\n\n${e.note ?? ""}\n\n${photoLinks("expense", e.id)}`,
    );
  for (const e of homeEnergy)
    money(
      `home-energy-${e.id}`,
      e.end,
      "Entered home energy",
      `Period: ${e.start} to ${e.end}\n\nWall energy (kWh):: ${num(e.kwh)}\n\n${e.note ?? ""}`,
    );
  for (const n of notes) {
    const date = localDay(n.at);
    connect(
      ensureDay(date),
      save({ id: `Notes/${date} Quick note ${n.id}`, kind: "note", date, title: `Quick note · ${date}`, body: n.body }),
    );
  }

  const now = today();
  ensureDay(now);
  const months = new Map<string, string[]>();
  for (const note of catalog.values())
    if (note.kind === "day" && note.date) {
      const month = note.date.slice(0, 7);
      const list = months.get(month) ?? [];
      list.push(note.id);
      months.set(month, list);
      const d = days.get(note.date);
      if (d)
        note.body = `Distance (km):: ${num(d.km)}\n\nDrives:: ${d.drives}\n\nCharged (kWh):: ${num(d.energy)}\n\nCharges:: ${d.charges}`;
    }
  for (const [month, list] of months) {
    const m = await getMonthReport(month);
    const id = save({
      id: `Months/${month}`,
      title: month,
      kind: "month",
      date: `${month}-01`,
      body: [
        `Distance (km):: ${num(m.km)}`,
        `Uber (CAD):: ${num(m.earned)}`,
        `Landlord bill (CAD):: ${num(m.chargingBill)}`,
        `Away charging (CAD):: ${num(m.awayCost)}`,
        `Gas saved (CAD):: ${num(m.gasSaved)}`,
        `Expenses (CAD):: ${num(m.expenses)}`,
        `Loan paid through month end (CAD):: ${num(m.loanPaid)}`,
        link("Open monthly report", `/money/report?month=${month}`),
      ].join("\n\n"),
    });
    const year = month.slice(0, 4);
    const yearId = save({ id: `Years/${year}`, kind: "year", title: year, body: "" });
    connect(id, yearId);
    for (const day of list) connect(id, day);
  }
  save({
    id: "Home",
    kind: "index",
    title: "Model 3 Journal",
    body: [
      wiki(dayId(now), "Today"),
      wiki(`Months/${now.slice(0, 7)}`, "This month"),
      wiki(`Years/${now.slice(0, 4)}`, "This year"),
    ].join("\n"),
  });
  return vaultWrite(async () => {
    for (const file of await attachments()) {
      save({ id: file.note, kind: "file", title: file.name, date: file.date, body: attachmentBody(file) });
      connect(file.note, file.target);
    }
    for (const note of catalog.values()) {
      const ids = [...(related.get(note.id) ?? [])].filter((id) => catalog.has(id)).sort();
      const links = ids.map((id) => "- " + wiki(id, catalog.get(id)?.title)).join("\n");
      await upsertNote({
        ...note,
        body: [note.body, links ? "## Related notes\n\n" + links : ""].filter(Boolean).join("\n\n"),
      });
    }
    const state = { at: new Date().toISOString(), count: catalog.size };
    await atomic(statusFile, JSON.stringify(state));
    invalidateVaultSearch();
    return state;
  });
}

export { mindHref };
