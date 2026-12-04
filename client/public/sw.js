const CACHE_NAME = "comal-shell-v3";
const APP_SHELL = [
  "/",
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
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request).catch(async (error) => {
      if (event.request.mode === "navigate") {
        return (await caches.match(event.request)) ?? (await caches.match("/")) ?? Response.error();
      }
      const cached = await caches.match(event.request);
      if (cached) return cached;
      throw error;
    }),
  );
});
