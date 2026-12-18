/**
 * Menyelaraskan status validasi native (`:user-invalid` / `:user-valid`) dengan
 * atribut ARIA, lalu mengumumkan pesan error lewat satu live region polite.
 *
 * Browser hanya mengubah tampilan lewat CSS; `aria-invalid` tidak ikut berubah
 * sendiri. Tanpa jembatan ini, pengguna pembaca layar tidak tahu field mana yang
 * gagal divalidasi, dan field wajib yang masih kosong bisa diumumkan "invalid"
 * sejak halaman dimuat.
 *
 * Dipanggil sekali dari `main.tsx`; listener dipasang di document sehingga field
 * yang dirender belakangan (modal, tab, dsb.) tetap tercakup.
 */

const supportsUserInvalid = () =>
  typeof CSS !== 'undefined' && CSS.supports('selector(:user-invalid)');

let initialized = false;
let announcer: HTMLElement | null = null;
let announceTimer: ReturnType<typeof window.setTimeout> | undefined;
let announcedField: Element | null = null;

// Field yang status invalid-nya ditandai oleh skrip ini. `aria-invalid="true"`
// yang berasal dari server tidak kita hapus.
const flagged = new WeakSet<Element>();
// Field yang errornya sudah diumumkan, agar tidak diulang saat blur berikutnya.
const announced = new WeakSet<Element>();

/** Live region harus berada di dalam <dialog open> agar tidak ikut inert. */
function liveRegionHost(): HTMLElement {
  const dialogs = document.querySelectorAll<HTMLDialogElement>('dialog[open]');
  return dialogs[dialogs.length - 1] ?? document.body;
}

function getAnnouncer(): HTMLElement | null {
  if (typeof document === 'undefined' || !document.body) return null;

  const host = liveRegionHost();
  if (announcer?.isConnected && announcer.parentElement === host) return announcer;

  if (!announcer) {
    announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.className = 'visually-hidden';
  }
  host.append(announcer);
  return announcer;
}

/** Daftarkan/hapus id pesan error pada aria-describedby hanya saat pesan tampil. */
function linkError(el: HTMLElement, shown: boolean) {
  const errorId = el.dataset.error;
  if (!errorId) return;
  const ids = (el.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
  else el.removeAttribute('aria-describedby');
}

/** Teks seperti yang dibacakan pembaca layar: ikon teks ikut, aria-hidden dibuang. */
function spokenText(node: Element): string {
  const copy = node.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
  copy
    .querySelectorAll('[role="img"][aria-label]')
    .forEach((n) => n.replaceWith(`${n.getAttribute('aria-label')}: `));
  return copy.textContent.replace(/\s+/g, ' ').trim();
}

function announceError(el: HTMLElement) {
  const error = el.dataset.error ? document.getElementById(el.dataset.error) : null;
  const message = error
    ? spokenText(error)
    : (el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).validationMessage;
  const region = getAnnouncer();
  if (!message || !region) return;

  const labels = (el as HTMLInputElement).labels;
  const label = labels?.[0] ? `${spokenText(labels[0])}: ` : '';
  clearTimeout(announceTimer);
  region.textContent = '';
  announcedField = el;
  // Tunggu field tujuan fokus berikutnya selesai diumumkan pembaca layar.
  announceTimer = setTimeout(() => {
    region.textContent = label + message;
  }, 500);
}

// Kontrol yang bisa divalidasi native (tombol submit/reset bukan field).
const FIELD_SELECTOR =
  'input:not([type="hidden"], [type="submit"], [type="button"], [type="reset"], [type="image"]), select, textarea';

function syncAria(rawTarget: EventTarget | null, announce = false) {
  if (!(rawTarget instanceof HTMLElement)) return;
  if (!rawTarget.matches(FIELD_SELECTOR)) return;

  const el = rawTarget;
  const invalid = el.matches(':user-invalid');

  if (invalid) {
    if (announce && !announced.has(el)) {
      announceError(el);
      announced.add(el);
    }
    el.setAttribute('aria-invalid', 'true');
    linkError(el, true);
    flagged.add(el);
    return;
  }

  if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
    el.setAttribute('aria-invalid', 'false');
    linkError(el, false);
    flagged.delete(el);
    announced.delete(el);
    if (announcedField === el) {
      clearTimeout(announceTimer);
      if (announcer) announcer.textContent = '';
    }
  }
}

export function initNativeValidation() {
  if (typeof document === 'undefined' || initialized) return;
  initialized = true;

  if (!supportsUserInvalid()) {
    // `:user-invalid` sudah Baseline sejak 2023; bila tidak ada, cukup jangan
    // biarkan browser mengumumkan field wajib kosong sebagai invalid di awal.
    document.querySelectorAll<HTMLElement>(FIELD_SELECTOR).forEach((el) => {
      if (!el.hasAttribute('aria-invalid')) el.setAttribute('aria-invalid', 'false');
    });
    return;
  }

  document.querySelectorAll<HTMLElement>(FIELD_SELECTOR).forEach((el) => {
    syncAria(el);
  });

  document.addEventListener(
    'blur',
    (event) => {
      // Jangan umumkan dua kali: saat klik simpan, browser sendiri yang
      // mengumumkan pesan validasi untuk field pertama yang gagal.
      const next = event.relatedTarget;
      if (
        next instanceof HTMLElement &&
        next.closest('button[type="submit"], input[type="submit"]')
      ) {
        return;
      }
      syncAria(event.target, true);
    },
    true,
  );
  document.addEventListener(
    'input',
    (event) => {
      // Field yang dirender belakangan (modal, tab, dialog) belum tentu punya
      // `aria-invalid`, jadi jangan disaring berdasarkan atribut itu.
      syncAria(event.target);
    },
    true,
  );
  // Checkbox/radio bisa berubah status tanpa kehilangan fokus.
  document.addEventListener('change', (event) => syncAria(event.target, true), true);
  // Submit gagal memicu `invalid` pada setiap field yang gagal, termasuk field
  // wajib yang belum disentuh. Fokus pindah ke field pertama, jadi tidak perlu
  // diumumkan ulang di sini.
  document.addEventListener(
    'invalid',
    (event) => {
      if (event.target instanceof Element) announced.add(event.target);
      syncAria(event.target);
    },
    true,
  );
  document.addEventListener(
    'reset',
    (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      setTimeout(() => [...form.elements].forEach((el) => syncAria(el)), 0);
    },
    true,
  );
}
