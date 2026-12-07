import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { getAllDrives, localDay } from "./drive-data";
import { read, write } from "./db";
import { today } from "./journal-data";
import { carId } from "./live";

const DIR = "/demo-uploads";
const MAX = 10 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/heic": ".heic", "application/pdf": ".pdf" };

export const DOC_KINDS = [
  { value: "insurance", label: "Insurance" },
  { value: "registration", label: "Registration" },
  { value: "loan", label: "Loan agreement" },
  { value: "warranty", label: "Warranty" },
  { value: "purchase", label: "Purchase papers" },
  { value: "other", label: "Other" },
] as const;

export type Doc = { id: number; kind: string; title: string; expires_on: string | null; filename: string | null; mime: string | null; note: string | null; left: number | null };

export async function listDocuments(): Promise<Doc[]> {
  const rows = await read<Omit<Doc, "left">>("select id, kind, title, expires_on::text, filename, mime, note from journal.documents where deleted_at is null order by coalesce(expires_on, '9999-12-31'), id");
  const now = Date.parse(`${today()}T12:00:00Z`);
  return rows.map((r) => ({ ...r, left: r.expires_on ? Math.round((Date.parse(`${r.expires_on}T12:00:00Z`) - now) / 86_400_000) : null }));
}

function looksLike(mime: string, b: Buffer) {
  const starts = (...bytes: number[]) => bytes.every((v, i) => b[i] === v);
  const ascii = (from: number, to: number) => b.subarray(from, to).toString("latin1");
  if (mime === "image/jpeg") return starts(0xff, 0xd8, 0xff);
  if (mime === "image/png") return starts(0x89, 0x50, 0x4e, 0x47);
  if (mime === "image/webp") return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
  if (mime === "image/heic") return ascii(4, 8) === "ftyp" && /^(heic|heix|hevc|hevx|mif1|msf1)$/.test(ascii(8, 12));
  if (mime === "application/pdf") return ascii(0, 5) === "%PDF-";
  return false;
}

export async function addDocument(input: { kind: string; title: string; expires_on: string | null; note: string | null; file: File | null }): Promise<{ ok: boolean; message: string }> {
  if (!DOC_KINDS.some((k) => k.value === input.kind)) return { ok: false, message: "Choose what kind of document it is." };
  const title = input.title.trim().slice(0, 120);
  if (!title) return { ok: false, message: "Give it a name." };
  if (input.expires_on && !/^\d{4}-\d{2}-\d{2}$/.test(input.expires_on)) return { ok: false, message: "That date is not valid." };
  let filename: string | null = null;
  let mime: string | null = null;
  let bytes: number | null = null;
  if (input.file && input.file.size > 0) {
    const ext = TYPES[input.file.type];
    if (!ext) return { ok: false, message: "Only photos (JPEG, PNG, WebP, HEIC) or PDF files are allowed." };
    if (input.file.size > MAX) return { ok: false, message: "Each document can be at most 10 MB." };
    const data = Buffer.from(await input.file.arrayBuffer());
    if (!looksLike(input.file.type, data)) return { ok: false, message: "That file is not the type it claims to be." };
    filename = `${randomUUID()}${ext}`;
    await mkdir(DIR, { recursive: true });
    await writeFile(path.join(/*turbopackIgnore: true*/ DIR, filename), data);
    mime = input.file.type;
    bytes = input.file.size;
  }
  const note = input.note?.trim().slice(0, 500);
  try {
    await write("insert into journal.documents (kind, title, expires_on, filename, mime, bytes, note) values ($1, $2, $3, $4, $5, $6, $7)", [input.kind, title, input.expires_on === "" ? null : input.expires_on ?? null, filename, mime, bytes, note === "" ? null : note ?? null]);
    return { ok: true, message: "Added" };
  } catch (e) {
    if (filename) await unlink(path.join(/*turbopackIgnore: true*/ DIR, filename)).catch(() => { /* Preserve the primary error if file cleanup also fails. */ });
    console.error("[documents]", e);
    return { ok: false, message: "Couldn't save it." };
  }
}

/** Soft delete: the row stays, the file stays, and it disappears from the tray. */
export async function removeDocument(id: number) {
  await write("update journal.documents set deleted_at = now() where id = $1 and deleted_at is null", [id]);
}

export async function readDocument(filename: string): Promise<{ data: Buffer; mime: string } | null> {
  if (!/^[0-9a-f-]{36}\.[a-z]{3,4}$/.test(filename)) return null;
  const [row] = await read<{ mime: string }>("select mime from journal.documents where filename = $1 and deleted_at is null", [filename]);
  if (!row) return null;
  try {
    return { data: await readFile(path.join(/*turbopackIgnore: true*/ DIR, filename)), mime: row.mime };
  } catch {
    return null;
  }
}

/** Documents due in 30 days or fewer, for Needs attention. */
export async function documentsDue() {
  return (await listDocuments()).filter((d) => d.left != null && d.left <= 30);
}

// ---------- tires ----------

export type TireSet = { id: number; name: string; season: string; note: string | null };
export type TireEvent = { id: number; set_id: number; kind: "on" | "off" | "tread"; on_date: string; odometer: number | null; tread_mm: number | null; note: string | null };

const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export async function getTires() {
  const [sets, events, [odo], drives] = await Promise.all([
    read<TireSet>("select id, name, season, note from journal.tire_sets where deleted_at is null order by id"),
    read<TireEvent>("select id, set_id, kind, on_date::text, odometer::float as odometer, tread_mm::float as tread_mm, note from journal.tire_events where deleted_at is null order by on_date, id"),
    read<{ odometer: number | null }>("select odometer::float as odometer from positions where car_id = $1 order by date desc limit 1", [carId]),
    getAllDrives().catch(() => []),
  ]);
  const now = today();
  return sets.map((s) => {
    const ev = events.filter((e) => e.set_id === s.id);
    const ons = ev.filter((e) => e.kind === "on");
    const offs = ev.filter((e) => e.kind === "off");
    const lastOn = ons[ons.length - 1] ?? null;
    const lastOff = offs[offs.length - 1] ?? null;
    const mounted = !!lastOn && (!lastOff || lastOff.on_date < lastOn.on_date || (lastOff.on_date === lastOn.on_date && lastOff.id < lastOn.id));
    // km on the set: for each "on", up to the next "off" (or the odometer now while mounted)
    let km = 0;
    let known = true;
    for (const on of ons) {
      const off = offs.find((o) => o.on_date >= on.on_date && o.id > on.id);
      const end = off ? off.odometer : mounted && on === lastOn ? odo?.odometer ?? null : null;
      if (on.odometer == null || end == null) known = false;
      else km += Math.max(0, end - on.odometer);
    }
    // Efficiency by set: the owner's drives of 3 km or more while it was on.
    const spans = ons.map((on) => ({ from: on.on_date, to: offs.find((o) => o.on_date >= on.on_date && o.id > on.id)?.on_date ?? now }));
    const inSet = drives.filter((d) => d.whKm != null && d.km >= 3 && spans.some((sp) => localDay(d.start) >= sp.from && localDay(d.start) <= sp.to));
    const treads = ev.filter((e) => e.kind === "tread" && e.tread_mm != null);
    return {
      ...s, events: ev, mounted, km: known ? Math.round(km) : null,
      whKm: inSet.length >= 5 ? median(inSet.map((d) => d.whKm as number)) : null, drives: inSet.length,
      tread: treads.length ? { mm: treads[treads.length - 1].tread_mm as number, on: treads[treads.length - 1].on_date } : null,
    };
  });
}
export type TireView = Awaited<ReturnType<typeof getTires>>[number];

// ---------- charger notes ----------

export type ChargerNote = { id: number; place: string; stars: number | null; note: string | null; created: string };
export async function getChargerNotes(): Promise<ChargerNote[]> {
  return read<ChargerNote>("select id, place, stars, note, created_at::date::text as created from journal.charger_notes where deleted_at is null order by id desc limit 100");
}
