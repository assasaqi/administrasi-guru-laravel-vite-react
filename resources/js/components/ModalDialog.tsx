import { X } from '@phosphor-icons/react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { LIGHT_DISMISS_PROPS, useDialogLightDismiss } from '../lib/dialog';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: 'md' | 'lg';
  /** Gaya tombol silang di pojok kanan atas. */
  closeVariant?: 'plain' | 'danger';
  children: ReactNode;
}

export function ModalDialog({
  open,
  onClose,
  title,
  size = 'md',
  closeVariant = 'plain',
  children,
}: ModalDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useDialogLightDismiss(ref);

  const widthClass =
    size === 'lg'
      ? 'w-[min(820px,calc(100dvw-16px))]'
      : 'w-[min(680px,calc(100dvw-16px))]';

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      {...LIGHT_DISMISS_PROPS}
      onClose={() => {
        if (ref.current) ref.current.returnValue = '';
        onClose();
      }}
      className={`no-print m-auto max-h-[92dvh] ${widthClass} overflow-x-hidden overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 text-[var(--text)] shadow-xl backdrop:bg-[var(--overlay)] sm:rounded-3xl sm:p-6`}
    >
      <div className="-mx-4 mb-4 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 pb-3 sm:-mx-6 sm:mb-5 sm:px-6">
        <h1 id={titleId} className="text-base font-semibold sm:text-lg">
          {title}
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup popup"
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center cursor-pointer ${
            closeVariant === 'danger'
              ? 'rounded-md bg-[var(--danger)] text-white hover:brightness-110'
              : 'rounded-xl text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)]'
          }`}
        >
          <X size={20} weight={closeVariant === 'danger' ? 'bold' : 'regular'} aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
