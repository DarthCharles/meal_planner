const CACHE_NAME = "comal-shell-v7";
const OFFLINE_PAGE = "/offline.html";
const APP_SHELL = [
  OFFLINE_PAGE,
  "/fonts/lora-latin-wght-normal.woff2",
  "/fonts/source-sans-3-latin-wght-normal.woff2",
  "/manifest.webmanifest",
  "/manifest.es.webmanifest",
  "/comal-icon.svg",
  "/apple-touch-icon.png",
  "/comal-icon-192.png",
  "/comal-icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      ),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    // The API answers for itself: its responses are private and never cached.
    url.pathname.startsWith("/api/")
  ) {
    return;
  }

  const fallback = request.mode === "navigate" ? OFFLINE_PAGE : `${url.pathname}${url.search}`;
  if (!APP_SHELL.includes(fallback)) return;

  event.respondWith(
    fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(fallback)) ?? Response.error();
    }),
  );
});
