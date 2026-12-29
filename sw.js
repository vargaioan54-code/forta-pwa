// Service worker minimal: cachează shell-ul aplicației ca să funcționeze fără
// rețea după prima deschidere. Pozele de exerciții de pe jsDelivr se cachează
// oportunist ca stale-while-revalidate, ca să fie disponibile la sală.

const VERSIUNE = 'forta-v3';
const CDN_POZE = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db';

self.addEventListener('install', (e) => {
  // La install, ştergem TOATE cache-urile vechi ca să nu mai existe HTML/JS stale
  // de la versiuni anterioare. Apoi luăm imediat controlul.
  e.waitUntil(
    (async () => {
      const chei = await caches.keys();
      await Promise.all(chei.filter((c) => c !== VERSIUNE).map((c) => caches.delete(c)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      const chei = await caches.keys();
      await Promise.all(chei.filter((c) => c !== VERSIUNE).map((c) => caches.delete(c)));
      await self.clients.claim();
      const clienti = await self.clients.matchAll({ type: 'window' });
      for (const client of clienti) client.postMessage({ tip: 'sw-activat', versiune: VERSIUNE });
    })(),
  );
});

self.addEventListener('fetch', (e) => {
  const cerere = e.request;
  if (cerere.method !== 'GET') return;

  const url = new URL(cerere.url);
  const esteBundle = url.origin === location.origin;
  const estePoza = cerere.url.startsWith(CDN_POZE);

  if (!esteBundle && !estePoza) return;

  // Poze CDN: cache-first (nu se schimbă, economisim trafic la sală).
  if (estePoza) {
    e.respondWith(
      (async () => {
        const cache = await caches.open(VERSIUNE);
        const cachuit = await cache.match(cerere);
        if (cachuit) return cachuit;
        const raspuns = await fetch(cerere);
        if (raspuns && raspuns.ok) cache.put(cerere, raspuns.clone());
        return raspuns;
      })(),
    );
    return;
  }

  // Bundle propriu: network-first cu fallback la cache pentru offline.
  e.respondWith(
    (async () => {
      const cache = await caches.open(VERSIUNE);
      try {
        const raspuns = await fetch(cerere);
        if (raspuns && raspuns.ok) cache.put(cerere, raspuns.clone());
        return raspuns;
      } catch (_) {
        const cachuit = await cache.match(cerere);
        if (cachuit) return cachuit;
        throw _;
      }
    })(),
  );
});
