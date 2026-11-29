// Minimal service worker so Chrome offers "Install app". Only passes through this site's own files.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.origin === self.location.origin) e.respondWith(fetch(e.request));
});
