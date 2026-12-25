/*
 * Service worker Administrasi Guru Madrasah.
 *
 * Tugasnya:
 * 1. Membuat aplikasi dapat dipasang (installable PWA) di Chrome/Edge/Android.
 * 2. Menyimpan app shell + aset build ber-hash agar tetap bisa dibuka saat offline.
 *
 * Yang TIDAK pernah di-cache: semua request /api/* dan /sanctum/* (data pengguna,
 * sesi, dan mutasi harus selalu langsung ke server).
 *
 * Naikkan CACHE_NAME saat strategi/daftar precache berubah agar cache lama dibuang.
 */
const CACHE_NAME = 'adm-guru-v6';
const OFFLINE_URL = '/offline.html';

const CORE_ASSETS = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/favicon.ico',
  '/favicon-32x32.png',
  '/apple-touch-icon.png',
];

/** Ambil daftar aset ber-hash dari manifest Vite (`public/build/manifest.json`). */
async function collectBuildAssets() {
  const urls = new Set();
  try {
    const res = await fetch('/build/manifest.json', { cache: 'no-store' });
    if (!res.ok) return urls;

    const manifest = await res.json();
    for (const entry of Object.values(manifest)) {
      if (!entry || typeof entry !== 'object') continue;
      for (const file of [entry.file, ...(entry.css || []), ...(entry.assets || [])]) {
        if (typeof file === 'string' && file) urls.add(`/build/${file.replace(/^\/+/, '')}`);
      }
    }
  } catch {
    // Saat build belum ada (mis. mode dev murni) cukup lewati aset build.
  }
  return urls;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const urls = new Set(CORE_ASSETS);
      urls.add('/');

      for (const url of await collectBuildAssets()) urls.add(url);

      // Simpan satu per satu: satu file yang gagal tidak boleh menggagalkan instalasi.
      await Promise.allSettled(
        [...urls].map(async (url) => {
          try {
            const res = await fetch(url, { cache: 'no-store' });
            if (res.ok) await cache.put(url, res);
          } catch {
            // Abaikan; nanti dicoba lagi saat runtime.
          }
        }),
      );

      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('adm-guru-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

/** Cache-first untuk aset build ber-hash (nama file berubah bila isinya berubah). */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;

  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

/** Tampilkan versi terbaru dari cache, sambil memperbarui untuk permintaan berikutnya. */
async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);

  const network = fetch(request)
    .then((res) => {
      if (res.ok) cache.put(request, res.clone());
      return res;
    })
    .catch(() => null);

  if (cached) {
    // Perbarui di latar belakang; jangan menahan respons.
    network.catch(() => {});
    return cached;
  }

  const res = await network;
  return res || Response.error();
}

/** Navigasi: utamakan jaringan, jatuh ke shell terakhir atau halaman offline. */
async function handleNavigation(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const res = await fetch(request);
    if (
      res.ok &&
      (res.headers.get('content-type') || '').includes('text/html')
    ) {
      cache.put('/', res.clone());
    }
    return res;
  } catch {
    return (
      (await cache.match('/')) ||
      (await cache.match(OFFLINE_URL)) ||
      new Response('Offline', {
        status: 503,
        statusText: 'Offline',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      })
    );
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Streaming media (Range) tidak boleh di-cache.
  if (request.headers.has('range')) return;

  // API, sesi, status versi, dan file service worker sendiri selalu langsung ke jaringan.
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/sanctum/') ||
    url.pathname === '/sw.js' ||
    url.pathname === '/version.json'
  ) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }

  // Aset build Vite ber-hash: aman di-cache selamanya per versi.
  if (url.pathname.startsWith('/build/assets/')) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // Gambar/ikon/font/skrip lain di origin yang sama: stale-while-revalidate.
  const destination = request.destination;
  if (
    destination === 'image' ||
    destination === 'font' ||
    destination === 'style' ||
    destination === 'script'
  ) {
    event.respondWith(staleWhileRevalidate(request));
  }
});
