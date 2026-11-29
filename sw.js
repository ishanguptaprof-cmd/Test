// Expense app service worker: passes through this site's files and sends saved entries
// to your sheet in the background, even after the app is closed or the phone is locked.
const VERSION = '3.1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('message', e => { if (e.data === 'version' && e.source) e.source.postMessage({ type: 'version', version: VERSION }); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.origin === self.location.origin) e.respondWith(fetch(e.request));
});

self.addEventListener('sync', e => { if (e.tag === 'outbox') e.waitUntil(flush()); });

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('expense', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('outbox', { keyPath: 'id' }); r.result.createObjectStore('config'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx(store, mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode); const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req ? req.result : undefined); t.onerror = () => rej(t.error);
  });
}

async function flush() {
  const url = await tx('config', 'readonly', s => s.get('url'));
  const pin = await tx('config', 'readonly', s => s.get('pin'));
  if (!url || !pin) return;
  const items = await tx('outbox', 'readonly', s => s.getAll());
  let failed = false;
  for (const it of items) {
    try {
      const res = await fetch(url, { method: 'POST', body: JSON.stringify(Object.assign({ action: 'save', pin: pin }, it)) });
      const d = await res.json();
      if (d.ok) await tx('outbox', 'readwrite', s => s.delete(it.id)); else failed = true;
    } catch (x) { failed = true; }
  }
  const pages = await self.clients.matchAll({ includeUncontrolled: true });
  pages.forEach(c => c.postMessage('outbox-changed'));
  if (failed) throw new Error('Some entries are still waiting; the browser will retry.');
}
