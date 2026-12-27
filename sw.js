// Keeps a full copy of the game on the device so it opens without a connection.
const NAME = "nonogram-690ed6848689", FILES = ["app.js", "board.js", "engine.js", "figtree.woff2", "icon-180.png", "icon-192.png", "icon-512.png", "index.html", "manifest.webmanifest", "offline.js", "puzzles.js", "retired.js", "store.js", "style.css", "version.txt"];
self.addEventListener("install", e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" }))))));
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("nonogram-") && k !== NAME) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("message", e => { if (e.data === "update") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(NAME);
    const hit = await cache.match(e.request.mode === "navigate" ? "index.html" : e.request, { ignoreSearch: true });
    return hit || fetch(e.request);
  })());
});
