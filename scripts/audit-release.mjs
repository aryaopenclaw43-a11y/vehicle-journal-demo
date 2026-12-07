import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const top = new Set([
  ".dockerignore", ".gitignore", "ARTWORK.md", "Dockerfile", "LICENSE",
  "README.md", "RELEASE-REVIEW.md", "biome.json", "components.json", "compose.yaml", "db",
  "next-env.d.ts", "next.config.mjs", "package-lock.json", "package.json",
  "postcss.config.mjs", "public", "scripts", "src", "tsconfig.json",
]);
const binaryAssets = new Set(["public/scenes/demo-960.webp", "public/scenes/demo-1536.webp"]);
const prohibitedName = /^(?:\.git|\.env.*|\.aws|\.codex|\.claude|\.next|node_modules)$|\.(?:csv|dump|bak|log|sqlite3?|zip|pdf|py|ps1|pem|key)$/i;
const markers = [
  ["private hostname or mesh address", /\.ts\.net\b|desktop-[a-z0-9]{5,}|host\.docker\.internal/i],
  ["machine-specific user or path", /[a-z]:[\\/](?:users|teslamate)\b|\/mnt\/[a-z]\/|\/home\/[a-z0-9_-]+\//i],
  ["fixed calendar timestamps in seed SQL", /\b20\d{2}-\d{2}-\d{2}[ T]\d{2}:\d{2}/],
  ["credential signature", /-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:gh[pousr]_|xox[baprs]-|AIza|AKIA)[a-z\d_-]{12,}/i],
  ["potential personal email", /[a-z\d._%+-]+@[a-z\d.-]+\.(?:com|net|ca|org)\b/i],
  ["disallowed integration endpoint", /(?:mqtt|ftp):\/\/|(?:api\.telegram|open-meteo|tile\.openstreetmap)\.(?:org|com)\b|localhost:4000/i],
  ["external mount or control socket", /\/var\/run\/docker\.sock|network_mode:\s*host|external:\s*true/i],
];

const issues = [];
let checked = 0;

async function scan(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const path = resolve(dir, item.name);
    const name = relative(root, path).replaceAll("\\", "/");
    if (prohibitedName.test(item.name) || item.isSymbolicLink() || (dir === root && !top.has(item.name))) {
      issues.push(`${name}: prohibited file or directory`);
      continue;
    }
    if (item.isDirectory()) {
      await scan(path);
      continue;
    }

    const body = await readFile(path);
    checked++;
    if (binaryAssets.has(name)) {
      if (body.toString("ascii", 0, 4) !== "RIFF" || body.toString("ascii", 8, 12) !== "WEBP") {
        issues.push(`${name}: unexpected format`);
        continue;
      }
      for (let pos = 12; pos + 8 <= body.length;) {
        const chunk = body.toString("ascii", pos, pos + 4);
        const size = body.readUInt32LE(pos + 4);
        if (["EXIF", "XMP ", "ICCP"].includes(chunk)) issues.push(`${name}: metadata chunk ${chunk}`);
        pos += 8 + size + (size % 2);
      }
      continue;
    }
    if (body.includes(0)) {
      issues.push(`${name}: unexpected binary file`);
      continue;
    }
    // These pattern definitions intentionally contain the strings they check for.
    if (name === "scripts/audit-release.mjs") continue;
    for (const [label, re] of markers) {
      if (label === "fixed calendar timestamps in seed SQL" && !/^db\/[^/]+\.sql$/.test(name)) continue;
      if (re.test(body.toString("utf8"))) issues.push(`${name}: ${label}`);
    }
  }
}

await scan(root);
assert.equal(issues.length, 0, issues.join("\n"));
console.log(`Scanned ${checked} files. No matches for the configured release checks.`);
