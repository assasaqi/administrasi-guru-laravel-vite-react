import { DeviceMobileSlash } from '@phosphor-icons/react';

/**
 * Notifikasi penuh layar berbasis ikon saja saat lebar viewport di bawah 320px
 * (dikontrol lewat media query `@media screen and (max-width: 319.98px)` di index.css).
 */
export function SmallScreenGuard() {
  const message = 'Layar di bawah 320px tidak didukung. Gunakan layar minimal 320px.';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message}
      title={message}
      className="small-screen-guard min-h-[100dvh] flex-col items-center justify-center bg-[var(--bg)] p-4 text-[var(--danger)] no-print"
    >
      <div className="inline-flex h-20 w-20 items-center justify-center rounded-full border border-[var(--danger)]/20 bg-[var(--danger-bg)] text-[var(--danger)] shadow-[var(--shadow)]">
        <DeviceMobileSlash size={42} weight="duotone" aria-hidden="true" />
      </div>
      <span className="visually-hidden">{message}</span>
    </div>
  );
}
