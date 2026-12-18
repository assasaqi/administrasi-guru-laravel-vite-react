import { Warning, X } from '@phosphor-icons/react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export interface ConfirmOptions {
  /** Judul singkat, mis. "Hapus jadwal?" */
  title: string;
  /** Detail objek yang akan dihapus. */
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

interface PendingConfirm {
  options: ConfirmOptions;
  resolve: (value: boolean) => void;
}

const ConfirmContext = createContext<ConfirmFn>(async () => false);

/**
 * Pengganti window.confirm dengan dialog bergaya aplikasi (native <dialog>,
 * sehingga fokus, Esc, dan lapisan atas ditangani browser).
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const pendingRef = useRef<PendingConfirm | null>(null);
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  const settle = useCallback((value: boolean) => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    setOptions(null);
    pending?.resolve(value);
  }, []);

  const confirm = useCallback<ConfirmFn>((next) => {
    return new Promise<boolean>((resolve) => {
      // Permintaan baru membatalkan dialog yang belum dijawab.
      pendingRef.current?.resolve(false);
      pendingRef.current = { options: next, resolve };
      setOptions(next);
    });
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (options && !dialog.open) {
      dialog.showModal();
      cancelRef.current?.focus();
    } else if (!options && dialog.open) {
      dialog.close();
    }
  }, [options]);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={options?.description ? descriptionId : undefined}
        onClose={() => {
          if (dialogRef.current) dialogRef.current.returnValue = '';
          settle(false);
        }}
        onCancel={(event) => {
          event.preventDefault();
          settle(false);
        }}
        className="confirm-dialog m-auto w-[min(420px,calc(100dvw-24px))] rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-2xl backdrop:bg-[var(--overlay)]"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <span
              aria-hidden="true"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--danger-bg)] text-[var(--danger)]"
            >
              <Warning size={22} weight="fill" />
            </span>
            <div className="min-w-0 flex-1">
              <h1 id={titleId} className="text-base font-semibold leading-tight sm:text-lg">
                {options?.title ?? 'Konfirmasi'}
              </h1>
              {options?.description ? (
                <p id={descriptionId} className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                  {options.description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => settle(false)}
              aria-label="Tutup konfirmasi"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              <X size={17} aria-hidden="true" />
            </button>
          </div>

          <div className="mt-6 flex justify-end gap-2">
            <button
              ref={cancelRef}
              type="button"
              autoFocus
              onClick={() => settle(false)}
              className="inline-flex min-h-[42px] items-center justify-center rounded-full border border-[var(--border-subtle)] px-5 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              {options?.cancelLabel ?? 'Batal'}
            </button>
            <button
              type="button"
              onClick={() => settle(true)}
              className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-[var(--danger)] px-5 text-sm font-medium text-white hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
            >
              {options?.confirmLabel ?? 'Hapus'}
            </button>
          </div>
        </div>
      </dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  return useContext(ConfirmContext);
}
