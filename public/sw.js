const CACHE_NAME = "tinytummy-cache-v1";
const PRECACHE_ASSETS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/icon-512.png"
];

// Install event - Pre-cache shell resources
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log("[Service Worker] Pre-caching offline shell...");
      return cache.addAll(PRECACHE_ASSETS);
    })
  );
  // Activate SW immediately
  self.skipWaiting();
});

// Activate event - Clean up old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            console.log("[Service Worker] Removing old cache:", name);
            return caches.delete(name);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Fetch event - Serve from cache, fallback to network with dynamic caching
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Bypass non-GET requests (such as POST APIs)
  if (req.method !== "GET") {
    return;
  }

  // Handle API or cross-origin requests differently: network-first
  if (url.origin === self.location.origin && url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(req).catch(() => {
        return new Response(
          JSON.stringify({ error: "You are currently offline. This action requires internet access." }),
          { headers: { "Content-Type": "application/json" } }
        );
      })
    );
    return;
  }

  // Handle standard static app assets: Stale-While-Revalidate with full caching
  event.respondWith(
    caches.match(req).then((cachedResponse) => {
      if (cachedResponse) {
        // Fetch fresh copy in the background to update cache (Stale-While-Revalidate)
        fetch(req)
          .then((networkResponse) => {
            if (networkResponse.status === 200) {
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(req, networkResponse);
              });
            }
          })
          .catch(() => {
            // Ignore background fetch failures
          });
        return cachedResponse;
      }

      // Network fallback + cache on demand
      return fetch(req).then((networkResponse) => {
        // Only cache valid standard local GET responses
        if (
          networkResponse.status === 200 &&
          url.origin === self.location.origin &&
          !url.pathname.includes("/api/")
        ) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(req, responseToCache);
          });
        }
        return networkResponse;
      }).catch((err) => {
        // If everything fails (index.html, assets, etc.) fallback to root shell
        if (req.headers.get("accept")?.includes("text/html")) {
          return caches.match("/");
        }
        throw err;
      });
    })
  );
});
