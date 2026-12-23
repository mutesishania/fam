const CACHE_NAME = "lineage-offline-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("message", async (event) => {
  if (!event.data) return;
  if (event.data.type === "CLEAR_OFFLINE_CACHE") {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("lineage-offline")).map((k) => caches.delete(k)));
    await self.registration.unregister();
  }
  if (event.data.type === "WARM_OFFLINE_CACHE" && Array.isArray(event.data.urls)) {
    const cache = await caches.open(CACHE_NAME);
    for (const url of event.data.urls) {
      try {
        const res = await fetch(url, { credentials: "same-origin" });
        if (res.ok) await cache.put(url, res);
      } catch {
        // ignore individual offline warm errors
      }
    }
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/auth") || url.pathname.startsWith("/api/admin")) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && (req.mode === "navigate" || url.pathname.startsWith("/api/"))) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        return new Response("Offline — open a previously cached page or reconnect to load this view.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      })
  );
});
