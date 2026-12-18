import { DotsThreeVertical } from '@phosphor-icons/react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

export interface TableRowAction {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
}

interface TableRowActionsProps {
  actions: TableRowAction[];
  /** Tombol versi desktop (layar >= 640px). */
  children: ReactNode;
  label?: string;
}

/**
 * Aksi baris tabel: tombol biasa di desktop, satu tombol dropdown di mobile
 * agar kolom aksi tidak memakan lebar.
 *
 * Dropdown memakai pola ARIA menu lengkap: panah atas/bawah, Home/End, Escape,
 * Tab keluar, dan fokus kembali ke tombol pemicu saat ditutup.
 */
export function TableRowActions({ actions, children, label = 'Aksi baris' }: TableRowActionsProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Jenis fokus masuk setelah menu dirender (hanya untuk pembukaan via keyboard).
  const enterItemRef = useRef<'first' | 'last' | null>(null);
  const menuId = useId();

  const enabledItems = () =>
    Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [],
    );

  const focusItem = (where: 'first' | 'last') => {
    const items = enabledItems();
    items[where === 'first' ? 0 : items.length - 1]?.focus();
  };

  const openMenu = (enterItem: 'first' | 'last' | null) => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const width = 168;
    const height = actions.length * 44 + 12;
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.right - width));
    const top =
      rect.bottom + height + 8 > window.innerHeight
        ? Math.max(8, rect.top - height - 4)
        : rect.bottom + 4;

    enterItemRef.current = enterItem;
    setPos({ top, left });
    setOpen(true);
  };

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;

    const close = () => setOpen(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
      }
    };

    window.addEventListener('resize', close);
    // Menu diposisikan fixed, jadi tutup saat tabel/halaman digulir.
    window.addEventListener('scroll', close, true);
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('keydown', onKey);
    };
    // closeMenu hanya memakai setter stabil dan ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Fokus masuk ke menu hanya saat dibuka lewat keyboard.
  useEffect(() => {
    if (!open || enterItemRef.current === null) return;
    const where = enterItemRef.current;
    enterItemRef.current = null;
    focusItem(where);
  }, [open]);

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = enabledItems();
    if (items.length === 0) return;

    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    const current = currentIndex === -1 ? 0 : currentIndex;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        items[(current + 1) % items.length]?.focus();
        break;
      case 'ArrowUp':
        event.preventDefault();
        items[(current - 1 + items.length) % items.length]?.focus();
        break;
      case 'Home':
        event.preventDefault();
        items[0]?.focus();
        break;
      case 'End':
        event.preventDefault();
        items[items.length - 1]?.focus();
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        break;
      case 'Tab':
        // Tutup tanpa mencegah default: kembalikan fokus ke pemicu lebih dulu,
        // sehingga browser melanjutkan urutan Tab dari posisi pemicu (bukan dari
        // menu portal yang berada di akhir <body>).
        closeMenu(false);
        triggerRef.current?.focus();
        break;
      default:
        break;
    }
  };

  return (
    <>
      <div className="sm:hidden">
        <button
          ref={triggerRef}
          type="button"
          onClick={(event) => {
            if (open) {
              closeMenu();
              return;
            }
            // Klik keyboard (Enter/Space) punya detail 0; klik pointer tidak.
            openMenu(event.detail === 0 ? 'first' : null);
          }}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            event.preventDefault();
            if (open) focusItem(event.key === 'ArrowDown' ? 'first' : 'last');
            else openMenu(event.key === 'ArrowDown' ? 'first' : 'last');
          }}
          aria-label={label}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
        >
          <DotsThreeVertical size={18} weight="bold" aria-hidden="true" />
        </button>
      </div>

      <div className="hidden items-center gap-1.5 whitespace-nowrap sm:flex">{children}</div>

      {open
        ? createPortal(
            <>
              <div
                className="fixed inset-0 z-[90]"
                onClick={() => setOpen(false)}
                aria-hidden="true"
              />
              <div
                ref={menuRef}
                id={menuId}
                role="menu"
                aria-label={label}
                aria-orientation="vertical"
                onKeyDown={handleMenuKeyDown}
                onBlur={(event) => {
                  const next = event.relatedTarget as Node | null;
                  if (
                    next &&
                    (menuRef.current?.contains(next) || triggerRef.current?.contains(next))
                  ) {
                    return;
                  }
                  setOpen(false);
                }}
                style={{ position: 'fixed', top: pos.top, left: pos.left, width: 168 }}
                className="z-[100] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-1 shadow-[0_18px_40px_rgba(18,36,10,0.18)]"
              >
                {actions.map((action) => (
                  <button
                    key={action.label}
                    type="button"
                    role="menuitem"
                    disabled={action.disabled}
                    onPointerEnter={(event) => event.currentTarget.focus({ preventScroll: true })}
                    onClick={() => {
                      triggerRef.current?.focus();
                      setOpen(false);
                      action.onSelect();
                    }}
                    className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
                      action.danger
                        ? 'text-[var(--danger)] hover:bg-[var(--danger-bg)]'
                        : 'text-[var(--text)] hover:bg-[var(--nav-hover-bg)]'
                    }`}
                  >
                    {action.icon}
                    <span>{action.label}</span>
                  </button>
                ))}
              </div>
            </>,
            document.body,
          )
        : null}
    </>
  );
}
