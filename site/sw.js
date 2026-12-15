// Service worker: app shell from cache, job list network-first (offline falls back to last saved list)
const CACHE = "job-tracker-v9";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Sign-in, sync and run go straight to the server, never from the cache.
  // /api/jobs is network-first below, so the job list still opens offline.
  if (url.pathname.startsWith("/api/") && url.pathname !== "/api/jobs") return;

  // Fresh data and pages first, cached copy when offline
  if (url.pathname.endsWith("jobs.json") || url.pathname === "/api/jobs" || e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
          return res;
        })
        .catch(() => caches.match(e.request).then((r) => r || caches.match("index.html")))
    );
    return;
  }

  // Icons, manifest: cache first
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
