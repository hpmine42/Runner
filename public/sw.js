const CACHE_NAME = 'subway-runner-v8';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

function shellUrl(path) {
  return new URL(path, self.registration.scope).href;
}

async function precacheApp() {
  const cache = await caches.open(CACHE_NAME);
  const indexUrl = shellUrl('./index.html');
  const response = await fetch(indexUrl);
  if (!response.ok) {
    throw new Error(`Unable to precache app shell: ${response.status}`);
  }

  // Vite hashes production JS/CSS filenames. Discover them from the built
  // HTML instead of maintaining a second, easily stale asset list.
  const html = await response.clone().text();
  const urls = new Set(APP_SHELL.map(shellUrl));
  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const url = new URL(match[1], indexUrl);
    if (
      url.origin === self.location.origin &&
      /\.(?:js|css|webmanifest|svg|png|jpe?g|woff2?)(?:$|\?)/.test(url.pathname)
    ) {
      urls.add(url.href);
    }
  }

  await cache.put(indexUrl, response);
  await cache.addAll([...urls]);
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheApp().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(shellUrl('./index.html'), copy));
          }
          return response;
        })
        .catch(() => caches.match(shellUrl('./index.html'))),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});
