// The offline page is always available. A Glance reading is saved only by a marked refresh from an opted-in browser.
const CACHE = "vehicle-journal-demo-offline-v1";
let generation = 0;
let pending = Promise.resolve();

function cacheJob(run) {
  const next = pending.then(run);
  pending = next.catch(() => { /* A failed cache operation must leave the queue usable. */ });
  return pending;
}

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add("/offline.html")).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.delete("vehicle-journal-demo-offline-v0").then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => {
  if (e.data !== "clear") return;
  generation++;
  e.waitUntil(cacheJob(async () => (await caches.open(CACHE)).delete("/api/glance")));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/api/glance") {
    const seenGeneration = generation;
    const refresh = req.headers.get("X-Journal-Offline") === "save";
    e.respondWith((async () => {
      try {
        const response = await fetch(req);
        if (response.headers.get("X-Journal-Privacy") === "redacted") {
          generation++;
          await cacheJob(async () => (await caches.open(CACHE)).delete("/api/glance"));
          return response;
        }
        if (refresh && response.ok) {
          await cacheJob(async () => {
            if (generation === seenGeneration) await (await caches.open(CACHE)).put("/api/glance", response.clone());
          });
        }
        return response;
      } catch {
        await pending;
        const cache = await caches.open(CACHE);
        return (await cache.match("/api/glance")) || new Response('{"error":"offline"}', {
          status: 503,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      }
    })());
    return;
  }
  if (req.mode === "navigate") e.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
});
