const shell = /*__SHELL__*/ [];
const cacheName = 'aerosathi-shell-__VERSION__';
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(shell)));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('aerosathi-shell-') && key !== cacheName)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (
    request.mode === 'navigate' &&
    /^\/(?:[a-z-]+\/?)?$/.test(url.pathname) &&
    url.pathname !== '/api'
  ) {
    event.respondWith(
      fetch(request, { cache: 'no-cache' }).catch(async () =>
        (await caches.open(cacheName)).match('/index.html', { ignoreVary: true }),
      ),
    );
  } else if (shell.includes(url.pathname) && !url.search) {
    event.respondWith(
      caches
        .open(cacheName)
        .then(
          async (cache) =>
            (await cache.match(url.pathname, { ignoreVary: true })) || fetch(request),
        ),
    );
  }
});
