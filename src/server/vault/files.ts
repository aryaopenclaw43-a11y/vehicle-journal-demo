import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";

export const root = resolve(/*turbopackIgnore: true*/ "/demo-vault");
export const start = "<!-- journal:start -->";
export const end = "<!-- journal:end -->";
export const owner = "## My notes";

const kindFolders = new Set([
  "Days",
  "Months",
  "Years",
  "Drives",
  "Charges",
  "Places",
  "Money",
  "Notes",
  "Files",
  "Tags",
]);
export const slug = (s: string) =>
  s
    .normalize("NFKC")
    // biome-ignore lint/suspicious/noControlCharactersInRegex: Windows filenames cannot contain C0 controls.
    .replace(/[<>:"/\\|?*\[\]#^\x00-\x1f]/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[. ]+$/, "")
    .slice(0, 80) || "Unnamed";
const digest = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 12);
export const dayId = (day: string) => `Days/${day.slice(0, 4)}/${day}`;
export const placeId = (place: string) => `Places/${slug(place)} ${digest(place)}`;
export const mindHref = (id: string) => `/mind?note=${encodeURIComponent(id)}`;

export function validId(id: string) {
  const parts = id.split("/");
  return (
    id === "Home" ||
    (parts.length >= 2 &&
      parts.length <= 3 &&
      kindFolders.has(parts[0]) &&
      parts.every(
        // biome-ignore lint/suspicious/noControlCharactersInRegex: Reject control characters before opening a Vault path.
        (part) => part.length > 0 && part.length <= 160 && !part.startsWith(".") && !/[\\:*?"<>|\x00-\x1f]/.test(part),
      ))
  );
}

async function checked(rel: string) {
  const target = resolve(root, rel);
  if (!target.startsWith(root + sep)) throw new Error("Invalid vault path");
  let dir = root;
  for (const part of rel.split("/")) {
    dir = join(/*turbopackIgnore: true*/ dir, part);
    const stat = await lstat(dir).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
      return null;
    });
    if (stat?.isSymbolicLink()) throw new Error("Vault links are not followed");
  }
  return target;
}

export async function atomic(rel: string, contents: string | Uint8Array, expected?: string) {
  const target = await checked(rel);
  await mkdir(dirname(target), { recursive: true });
  const temporary = target + "." + randomUUID() + ".tmp";
  try {
    await writeFile(temporary, contents, { flag: "wx" });
    if (expected !== undefined && (await readFile(/*turbopackIgnore: true*/ target, "utf8")) !== expected) return false;
    await rename(temporary, target);
    return true;
  } finally {
    await rm(temporary, { force: true });
  }
}

export async function readVault(rel: string) {
  const target = await checked(rel);
  return readFile(/*turbopackIgnore: true*/ target).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
}

const globalQueue = globalThis as typeof globalThis & { journalVaultQueue?: Promise<unknown> };
export function vaultWrite<T>(run: () => Promise<T>) {
  const next = (globalQueue.journalVaultQueue ?? Promise.resolve()).then(run);
  globalQueue.journalVaultQueue = next.catch(() => undefined);
  return next;
}

export type Note = {
  id: string;
  kind: string;
  title: string;
  date?: string;
  body: string;
  fields?: Record<string, number>;
};

export function wiki(id: string, label = id.split("/").at(-1) ?? id) {
  return `[[${id}|${label.replace(/[\[\]|\r\n]/g, " ")}]]`;
}

function region(text: string) {
  const marks = /^(<!-- journal:start -->)\r?$/m.exec(text);
  const close = /^(<!-- journal:end -->)\r?$/m.exec(text);
  if (!marks || !close || close.index <= marks.index) return null;
  return { from: marks.index + marks[0].length, to: close.index };
}

export async function upsertNote(note: Note) {
  if (!validId(note.id)) throw new Error("Invalid note ID");
  const rel = note.id + ".md";
  const existing = (await readVault(rel))?.toString("utf8");
  // Keep file headers and owner edits byte-for-byte. Dynamic figures go inside the managed region.
  const body = note.body
    .replaceAll(start, "&lt;!-- journal:start --&gt;")
    .replaceAll(end, "&lt;!-- journal:end --&gt;");
  if (existing !== undefined) {
    const r = region(existing);
    if (!r) return;
    const updated = existing.slice(0, r.from) + "\n" + body + "\n" + existing.slice(r.to);
    if (updated !== existing) await atomic(rel, updated, existing);
    return;
  }
  const meta = Object.entries({
    type: note.kind,
    title: note.title,
    ...(note.date ? { date: note.date } : {}),
    ...note.fields,
  })
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join("\n");
  await atomic(
    rel,
    `---\n${meta}\n---\n\n# ${note.title.replace(/[\r\n]/g, " ")}\n\n${start}\n${body}\n${end}\n\n${owner}\n`,
  );
}

export async function getNote(id: string) {
  if (!validId(id)) return null;
  const raw = (await readVault(id + ".md"))?.toString("utf8");
  if (raw === undefined) return null;
  const managed = region(raw);
  const mine = managed ? /^## My notes[ \t]*\r?$/m.exec(raw.slice(managed.to)) : null;
  const ownerAt = mine && managed ? managed.to + mine.index + mine[0].length : null;
  return {
    id,
    title: /^# (.+)$/m.exec(raw)?.[1] ?? id.split("/").at(-1) ?? id,
    kind: id.split("/")[0],
    body: managed ? raw.slice(managed.from, managed.to).trim() : raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, ""),
    mine: ownerAt == null ? null : raw.slice(ownerAt).replace(/^\r?\n/, ""),
    raw,
    ownerAt,
  };
}

export async function saveOwner(id: string, text: string) {
  if (text.length > 100_000) throw new Error("Keep the note under 100,000 characters.");
  return vaultWrite(async () => {
    const note = await getNote(id);
    if (!note || note.ownerAt == null) throw new Error("This file has no editable My notes section.");
    if (!(await atomic(id + ".md", note.raw.slice(0, note.ownerAt) + "\n" + text, note.raw)))
      throw new Error("This note changed while you were editing.");
  });
}

export async function noteIds() {
  const result: string[] = [];
  async function walk(dir: string, depth: number) {
    const entries = await readdir(join(/*turbopackIgnore: true*/ root, dir), { withFileTypes: true }).catch((e: NodeJS.ErrnoException) => {
      if (e.code !== "ENOENT") throw e;
      return [];
    });
    for (const entry of entries) {
      const rel = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory() && depth < 2 && (depth || kindFolders.has(entry.name))) await walk(rel, depth + 1);
      if (entry.isFile() && rel.endsWith(".md") && validId(rel.slice(0, -3))) result.push(rel.slice(0, -3));
    }
  }
  await walk("", 0);
  return result.sort();
}
