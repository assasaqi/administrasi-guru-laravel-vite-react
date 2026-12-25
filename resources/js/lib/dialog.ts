import { useEffect, type RefObject } from 'react';

// `closedby` belum tercantum di tipe React, tetapi didukung Chrome/Firefox.
// Saat tidak didukung (mis. Safari), `useDialogLightDismiss` menangani light dismiss.
export const LIGHT_DISMISS_PROPS = { closedby: 'any' } as Record<string, string>;
export const STRICT_MODAL_PROPS = { closedby: 'none' } as Record<string, string>;

/**
 * Fallback light dismiss untuk `<dialog closedby="any">` pada browser tanpa
 * dukungan properti `closedBy`. Menguji koordinat pointer (bukan `event.target`)
 * agar klik pada padding atau drag seleksi teks tidak ikut menutup dialog.
 */
export function useDialogLightDismiss(
  ref: RefObject<HTMLDialogElement | null>,
  enabled = true,
) {
  useEffect(() => {
    if (!enabled) return;
    const dialog = ref.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event)) dialog.close();
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [ref, enabled]);
}
