const CACHE_NAME = 'balance-tracker-cache-v1.1.1';
const APP_SHELL = ['./', './index.html', './manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isNavigation =
    request.mode === 'navigate' ||
    request.destination === 'document' ||
    (request.headers.get('accept') || '').includes('text/html');

  // Network-first strategy: published updates load immediately when online,
  // with clean fallback to cache when offline.
  // Use request.url instead of passing a mode:'navigate' Request with init options,
  // and unwrap redirected navigation responses for Safari/WebKit compatibility.
  const networkFetch = fetch(request.url, { cache: 'no-cache' }).then((res) => {
    if (isNavigation && res.redirected) {
      return new Response(res.body, {
        status: res.status,
        statusText: res.statusText,
        headers: res.headers,
      });
    }
    return res;
  });

  event.respondWith(
    networkFetch
      .then((networkResponse) => {
        if (networkResponse && networkResponse.ok) {
          const copyForRequest = networkResponse.clone();
          const copyForIndex = isNavigation ? networkResponse.clone() : null;
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, copyForRequest);
            if (copyForIndex) {
              cache.put('./index.html', copyForIndex);
            }
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (isNavigation) {
          const indexFallback =
            (await caches.match('./index.html')) ||
            (await caches.match('./'));
          if (indexFallback) return indexFallback;
        }
        return new Response('Offline', {
          status: 503,
          statusText: 'Offline',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })
  );
});
