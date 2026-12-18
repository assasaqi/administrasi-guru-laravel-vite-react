import { CircleNotch } from '@phosphor-icons/react';
import { useIsMutating } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

/**
 * Indikator global untuk semua aksi simpan/edit/hapus (mutasi TanStack Query).
 * Tampil di tengah layar dengan jeda singkat agar aksi yang sangat cepat tidak berkedip.
 * Memakai Popover API agar tetap berada di lapisan teratas di atas modal/dialog.
 */
export function MutationIndicator() {
  const activeCount = useIsMutating();
  const [visible, setVisible] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeCount === 0) {
      setVisible(false);
      return;
    }

    const timer = window.setTimeout(() => setVisible(true), 180);
    return () => window.clearTimeout(timer);
  }, [activeCount]);

  useEffect(() => {
    const el = popRef.current;
    if (!el || typeof el.showPopover !== 'function') return;

    try {
      if (visible && !el.matches(':popover-open')) {
        el.showPopover();
      } else if (!visible && el.matches(':popover-open')) {
        el.hidePopover();
      }
    } catch {
      // Abaikan bila popover tidak dapat dibuka/ditutup pada kondisi tertentu.
    }
  }, [visible]);

  return (
    <div
      ref={popRef}
      popover="manual"
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-0 z-[90] m-0 h-full w-full max-w-none border-0 bg-transparent p-0 text-[var(--text)]"
    >
      <div className="grid h-full w-full place-items-center p-4">
        <div
          className={`flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-2.5 text-xs font-medium text-[var(--text)] shadow-[var(--shadow)] transition duration-200 ${
            visible ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
          }`}
        >
          <CircleNotch
            size={16}
            weight="bold"
            className="animate-spin text-[var(--primary)]"
            aria-hidden="true"
          />
          <span>{visible ? 'Menyimpan perubahan...' : ''}</span>
        </div>
      </div>
    </div>
  );
}
