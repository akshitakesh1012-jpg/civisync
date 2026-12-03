const CACHE_NAME = 'civisync-cache-v2';
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/style.css',
  '/script.js'
];

// 1. INSTALL PHASE: Cache core assets, but don't crash if one fails
self.addEventListener('install', (event) => {
  self.skipWaiting(); // Force the waiting SW to become active immediately
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[Service Worker] Caching core assets');
      // Using a map to cache individually so one missing file (like a logo) doesn't fail the whole install
      return Promise.allSettled(
        ASSETS_TO_CACHE.map(asset => cache.add(asset).catch(err => console.warn(`[Service Worker] Failed to cache ${asset}:`, err)))
      );
    })
  );
});

// 2. ACTIVATE PHASE: Clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim()); // Take control of all pages immediately
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('[Service Worker] Clearing old cache');
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
});

// 3. FETCH PHASE: Bulletproof Network-First Strategy
self.addEventListener('fetch', (event) => {
  // Ignore non-HTTP requests (like chrome-extension:// or data: URIs)
  if (!event.request.url.startsWith('http')) return;

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        // If the network response is valid, clone it and put it in the cache
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch((err) => {
        // If the network fails (user is offline), try to find it in the cache!
        console.warn('[Service Worker] Network request failed, falling back to cache...', err);
        return caches.match(event.request);
      })
  );
});