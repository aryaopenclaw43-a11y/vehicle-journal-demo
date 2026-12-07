import "server-only";

import { randomUUID } from "node:crypto";
import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import { today } from "../journal-data";
import { atomic, dayId, getNote, readVault, root, slug, upsertNote, vaultWrite, wiki } from "./files";

export const FILE_LIMIT = 25 * 1024 * 1024;
const TOTAL_LIMIT = 5 * 1024 ** 3;
export type Attachment = {
  id: string;
  path: string;
  name: string;
  mime: string;
  size: number;
  date: string;
  caption: string;
  target: string;
  note: string;
};
const ledger = "_journal-files.json";

export async function attachments(): Promise<Attachment[]> {
  const data = await readVault(ledger);
  return data ? (JSON.parse(data.toString("utf8")) as Attachment[]) : [];
}

export function isPreviewPhoto(row: Attachment) {
  return ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(row.mime);
}

function officeZip(data: Buffer) {
  // Inspect the actual ZIP directory. Reject generic ZIPs and macro-enabled Open XML files.
  const eocd = data.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0 || eocd + 22 > data.length) return null;
  const entries = data.readUInt16LE(eocd + 10);
  let at = data.readUInt32LE(eocd + 16);
  const names = new Set<string>();
  for (let i = 0; i < entries; i++) {
    if (at + 46 > eocd || data.readUInt32LE(at) !== 0x02014b50) return null;
    const length = data.readUInt16LE(at + 28);
    const name = data.toString("utf8", at + 46, at + 46 + length);
    if (/vbaProject|\.exe$|\.js$|\.ps1$|\.vbs$|\.dll$/i.test(name) || name.split("/").includes("..")) return null;
    names.add(name);
    at += 46 + length + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
  if (!names.has("[Content_Types].xml")) return null;
  if (names.has("word/document.xml"))
    return ["docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
  if (names.has("xl/workbook.xml"))
    return ["xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
  if (names.has("ppt/presentation.xml"))
    return ["pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"];
  return null;
}

export function identify(data: Buffer) {
  const ascii = (from: number, to: number) => data.toString("ascii", from, to);
  if (ascii(0, 5) === "%PDF-") return ["pdf", "application/pdf"];
  if (data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return ["png", "image/png"];
  if (data[0] === 255 && data[1] === 216 && data[2] === 255) return ["jpg", "image/jpeg"];
  if (/^GIF8[79]a$/.test(ascii(0, 6))) return ["gif", "image/gif"];
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return ["webp", "image/webp"];
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE") return ["wav", "audio/wav"];
  if (ascii(4, 8) === "ftyp" && /^(heic|heix|hevc|mif1)$/.test(ascii(8, 12))) return ["heic", "image/heic"];
  if (ascii(4, 8) === "ftyp" && /^(isom|mp4[a-z0-9]|avc1|M4V |qt  )$/.test(ascii(8, 12))) return ["mp4", "video/mp4"];
  if (ascii(0, 3) === "ID3") return ["mp3", "audio/mpeg"];
  if (ascii(0, 2) === "PK") return officeZip(data);
  return null;
}

export function attachmentBody(file: Attachment) {
  const name = file.name.replace(/[\[\]]/g, "");
  return [
    `File: [${name}](/api/mind/files/${file.id})`,
    `Local file: [[${file.path}|${name}]]`,
    `Size: ${file.size.toLocaleString("en-CA")} bytes`,
    `Attached to ${wiki(file.target)}`,
    file.caption,
  ]
    .filter(Boolean)
    .join("\n\n");
}

async function usedBytes(dir = join(root, "Files")): Promise<number> {
  const entries = await readdir(/*turbopackIgnore: true*/ dir, { withFileTypes: true }).catch((e: NodeJS.ErrnoException) => {
    if (e.code !== "ENOENT") throw e;
    return [];
  });
  let size = 0;
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) size += await usedBytes(path);
    else if (entry.isFile() && !entry.name.endsWith(".md")) size += (await lstat(path)).size;
  }
  return size;
}

export async function addAttachment(file: File, target: string, caption: string) {
  if (file.size <= 0 || file.size > FILE_LIMIT) throw new Error("Choose a file up to 25 MB.");
  const data = Buffer.from(await file.arrayBuffer());
  const type = identify(data);
  if (!type)
    throw new Error("Use a photo, PDF, audio or video clip, or a Word, Excel or PowerPoint file without macros.");
  return vaultWrite(async () => {
    const date = today();
    const chosen = target || dayId(date);
    if (!(await getNote(chosen))) throw new Error("That vault note is no longer available.");
    if ((await usedBytes()) + data.length > TOTAL_LIMIT)
      throw new Error("The vault’s 5 GB file limit has been reached.");
    const id = randomUUID();
    const folder = `Files/${date.slice(0, 4)}`;
    const base = slug(file.name.replace(/\.[^./\\]+$/, ""));
    const name = `${base}.${type[0]}`;
    const note = `${folder}/${date} ${base} ${id}`;
    const row: Attachment = {
      id,
      path: `${folder}/${id}.${type[0]}`,
      name,
      mime: type[1],
      size: data.length,
      date,
      caption: caption.trim().slice(0, 3000),
      target: chosen,
      note,
    };
    const list = await attachments();
    await atomic(row.path, data);
    await upsertNote({ id: note, kind: "file", title: name, date, body: attachmentBody(row) });
    await atomic(ledger, JSON.stringify([...list, row]));
    return row;
  });
}
