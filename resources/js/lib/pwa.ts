/**
 * Pendaftaran service worker untuk PWA:
 * - membuat aplikasi dapat dipasang (Install) dari browser;
 * - mengaktifkan cache app shell sehingga aplikasi tetap terbuka saat offline.
 *
 * `public/sw.js` hanya aktif di secure context (HTTPS atau localhost), jadi
 * pemanggilan aman diabaikan saat aplikasi diakses lewat HTTP biasa.
 */
import { SW_UPDATE_EVENT } from './appRelease';

let refreshing = false;

export function initPwa() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!window.isSecureContext) return;

  // Saat SW versi baru mengambil alih, muat ulang sekali agar aset lama dan
  // baru tidak tercampur. Pada pemasangan pertama belum ada controller, jadi
  // halaman tidak perlu dimuat ulang.
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          window.dispatchEvent(new Event(SW_UPDATE_EVENT));
        }
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              window.dispatchEvent(new Event(SW_UPDATE_EVENT));
            }
          });
        });
      })
      .catch((error) => {
        console.error('Gagal mendaftarkan service worker:', error);
      });
  });
}
