import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { read, write } from "./db";
import { getSettings, sNum } from "./journal-data";

// Photos for drives (item 38) and receipts (item 58). Files go in the uploads Docker volume, never in the database.
// Images only, 5 MB each, and a total cap so the disk cannot fill up by accident.
const DIR = "/demo-uploads";
export const MAX_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif", "image/heic": ".heic" };

export type Kind = "drive" | "expense";
const TABLE = { drive: { table: "journal.drive_photos", ref: "drive_id" }, expense: { table: "journal.expense_photos", ref: "expense_id" } } as const;

export type Photo = { id: number; filename: string; bytes: number };

export async function listPhotos(kind: Kind, refId: number): Promise<Photo[]> {
  const t = TABLE[kind];
  return read<Photo>(`select id, filename, bytes from ${t.table} where ${t.ref} = $1 order by id`, [refId]);
}

export async function usedBytes() {
  const [r] = await read<{ n: string }>("select (coalesce((select sum(bytes) from journal.drive_photos), 0) + coalesce((select sum(bytes) from journal.expense_photos), 0))::text as n");
  return Number(r?.n ?? 0);
}

function looksLike(mime: string, b: Buffer) {
  const starts = (...bytes: number[]) => bytes.every((v, i) => b[i] === v);
  const ascii = (from: number, to: number) => b.subarray(from, to).toString("latin1");
  if (mime === "image/jpeg") return starts(0xff, 0xd8, 0xff);
  if (mime === "image/png") return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  if (mime === "image/gif") return ascii(0, 4) === "GIF8";
  if (mime === "image/webp") return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
  if (mime === "image/heic") return ascii(4, 8) === "ftyp" && /^(heic|heix|hevc|hevx|mif1|msf1)$/.test(ascii(8, 12));
  return false;
}

export async function savePhoto(kind: Kind, refId: number, file: File, capturedAt?: Date): Promise<{ ok: true; photo: Photo } | { ok: false; message: string }> {
  const ext = TYPES[file.type];
  if (!ext) return { ok: false, message: "Only photos are allowed (JPEG, PNG, WebP, GIF or HEIC)." };
  if (file.size <= 0) return { ok: false, message: "That file is empty." };
  if (file.size > MAX_BYTES) return { ok: false, message: "Each photo can be at most 5 MB." };
  const settings = await getSettings();
  const capMb = sNum(settings, "photo_cap_mb", 2048) ?? 2048;
  if ((await usedBytes()) + file.size > capMb * 1024 * 1024) return { ok: false, message: `The photo limit of ${capMb} MB is full. Remove some photos or raise the limit in Settings.` };
  // Do not trust the type the browser reports: check the first bytes really are that kind of image.
  const data = Buffer.from(await file.arrayBuffer());
  if (!looksLike(file.type, data)) return { ok: false, message: "That file is not a real photo of the type it claims to be." };
  const filename = `${randomUUID()}${ext}`;
  await mkdir(DIR, { recursive: true });
  await writeFile(path.join(/*turbopackIgnore: true*/ DIR, filename), data);
  const t = TABLE[kind];
  try {
    const params = [refId, filename, file.type, file.size];
    const [row] = capturedAt && kind === "drive" ? await write<Photo>(`
      insert into journal.drive_photos (drive_id, filename, mime, bytes, captured_at)
      values ($1, $2, $3, $4, $5) returning id, filename, bytes`, [...params, capturedAt]) :
      await write<Photo>(`insert into ${t.table} (${t.ref}, filename, mime, bytes) values ($1, $2, $3, $4) returning id, filename, bytes`, params);
    return { ok: true, photo: row };
  } catch (e) {
    await unlink(path.join(/*turbopackIgnore: true*/ DIR, filename)).catch(() => { /* Preserve the database result if file cleanup also fails. */ });
    throw e;
  }
}

export async function deletePhoto(kind: Kind, id: number) {
  const t = TABLE[kind];
  const rows = await write<{ filename: string }>(`delete from ${t.table} where id = $1 returning filename`, [id]);
  for (const r of rows) await unlink(path.join(/*turbopackIgnore: true*/ DIR, r.filename)).catch(() => { /* Preserve the database result if file cleanup also fails. */ });
}

/** Reads a stored photo, but only if the database knows about the filename (so no path tricks). */
export async function readPhoto(kind: Kind, filename: string): Promise<{ data: Buffer; mime: string } | null> {
  if (!/^[0-9a-f-]{36}\.[a-z]{3,4}$/.test(filename)) return null;
  const t = TABLE[kind];
  const [row] = await read<{ mime: string }>(`select mime from ${t.table} where filename = $1`, [filename]);
  if (!row) return null;
  try {
    return { data: await readFile(path.join(/*turbopackIgnore: true*/ DIR, filename)), mime: row.mime };
  } catch {
    return null;
  }
}
