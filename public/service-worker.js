/* Service worker KDMP. Naikkan VERSI setiap kali daftar berkas berubah.
   Berkas aplikasi: jaringan dulu (agar versi terbaru terpakai saat online), cache saat offline. */
const VERSI = 'kdmp-v1';
const INTI = ['aplikasi.html', 'manifest.webmanifest', 'pwa/ikon-192.png', 'pwa/ikon-512.png'];
const APLIKASI = ['kdmp-akuntansi.html', 'kdmp-pos-sembako.html', 'kdmp-usp.html'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSI).then((c) => c.addAll(INTI)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((k) => Promise.all(k.filter((n) => n !== VERSI).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// Peluncur meminta berkas aplikasi milik profil perangkat disimpan ke cache.
self.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.jenis !== 'simpan') return;
  const daftar = (d.berkas || []).filter((b) => APLIKASI.includes(b));
  e.waitUntil(
    caches.open(VERSI).then((c) => Promise.all(daftar.map((b) => c.add(b).catch(() => {})))).then(async () => {
      const c = await caches.open(VERSI);
      const ada = await Promise.all(daftar.map((b) => c.match(b).then((r) => !!r)));
      (await self.clients.matchAll()).forEach((k) => k.postMessage({ jenis: 'tersimpan', berkas: daftar, ada }));
    }),
  );
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(
    fetch(r)
      .then((res) => {
        if (res.ok) { const salin = res.clone(); caches.open(VERSI).then((c) => c.put(r, salin)); }
        return res;
      })
      .catch(() => caches.match(r, { ignoreSearch: true })),
  );
});
