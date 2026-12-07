import assert from "node:assert/strict";
import { get } from "node:http";

const host = "journal-demo.localhost:3180";

function request(path, requestHost = host) {
  return new Promise((resolve, reject) => {
    const req = get({ hostname: "127.0.0.1", port: 3180, path, headers: { Host: requestHost } }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      res.on("error", reject);
    });
    req.setTimeout(12000, () => req.destroy(new Error(`Timed out: ${path}`)));
    req.on("error", reject);
  });
}

const health = await request("/api/health");
assert.equal(health.status, 200);
assert.deepEqual(JSON.parse(health.body), { ok: true, dbRead: true, dbWrite: true, simulatedFeed: true });

const refused = await request("/", "localhost:3180");
assert.equal(refused.status, 421, "The demo must use its own hostname");

const routes = ["/", "/drives", "/drives/1", "/charging", "/charging/1", "/battery",
  "/winter", "/money", "/money/planner", "/car/care", "/mind", "/settings"];
for (const path of routes) {
  const page = await request(path);
  assert.equal(page.status, 200, path);
  assert.match(page.body.toString(), /Fictional vehicle journal/, path);
  assert.match(page.headers["content-security-policy"], /connect-src 'self';/, path);
}

const track = await request("/api/drives/1/track");
assert.equal(track.status, 200);
assert.ok(Object.keys(JSON.parse(track.body)).length > 0);

const artwork = await request("/scenes/demo-960.webp");
assert.equal(artwork.status, 200);
assert.match(artwork.headers["content-type"], /^image\/webp/);

console.log(`Verified ${routes.length} pages, the isolated hostname, demo database access, route playback data and artwork.`);
