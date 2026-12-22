import { DotsThreeVertical } from '@phosphor-icons/react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type ToggleEvent as ReactToggleEvent,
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
  label?: string;
  compact?: boolean;
  triggerClassName?: string;
}

const supportsPopover =
  typeof HTMLElement !== 'undefined' && 'popover' in HTMLElement.prototype;
const supportsCommand =
  typeof HTMLButtonElement !== 'undefined' && 'commandForElement' in HTMLButtonElement.prototype;
const supportsFocusGroup =
  typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype;
const supportsAnchorPositioning =
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('position-area: block-end');

/**
 * Aksi baris tabel dalam satu tombol dropdown (baik di mobile maupun desktop)
 * agar kolom aksi tetap ringkas dan seragam.
 *
 * Memakai Popover API + CSS Anchor Positioning + `focusgroup="menu nomemory"`
 * saat didukung browser, dengan fallback posisi tetap & navigasi keyboard ARIA
 * penuh (panah atas/bawah, Home/End, Escape, Tab) untuk browser lain.
 */
export function TableRowActions({
  actions,
  label = 'Aksi baris',
  compact = false,
  triggerClassName,
}: TableRowActionsProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Jenis fokus masuk setelah menu dibuka via keyboard.
  const enterItemRef = useRef<'first' | 'last' | null>(null);
  const pointerOpenRef = useRef(false);
  const triggerId = useId();
  const menuId = useId();

  const enabledItems = useCallback(
    () =>
      Array.from(
        menuRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [],
      ),
    [],
  );

  const focusItem = useCallback(
    (where: 'first' | 'last') => {
      const items = enabledItems();
      items[where === 'first' ? 0 : items.length - 1]?.focus({ preventScroll: true });
    },
    [enabledItems],
  );

  const positionFallbackMenu = useCallback(() => {
    const triggerRect = triggerRef.current?.getBoundingClientRect();
    if (!triggerRect) return;

    const menuEl = popoverRef.current ?? menuRef.current;
    const width = menuEl?.offsetWidth || 184;
    const height = menuEl?.offsetHeight || actions.length * 42 + 10;
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, triggerRect.right - width));
    const top =
      triggerRect.bottom + height + 8 > window.innerHeight
        ? Math.max(8, triggerRect.top - height - 4)
        : triggerRect.bottom + 4;

    if (supportsPopover && popoverRef.current) {
      popoverRef.current.style.left = `${left}px`;
      popoverRef.current.style.top = `${top}px`;
    } else {
      setPos({ top, left });
    }
  }, [actions.length]);

  const closeMenu = useCallback((restoreFocus = false) => {
    if (supportsPopover) {
      const el = popoverRef.current;
      if (el?.matches(':popover-open')) {
        el.hidePopover();
      }
      setOpen(false);
    } else {
      setOpen(false);
    }
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const openFallbackMenu = useCallback(
    (enterItem: 'first' | 'last' | null) => {
      enterItemRef.current = enterItem;
      positionFallbackMenu();
      setOpen(true);
    },
    [positionFallbackMenu],
  );

  const handlePopoverToggle = (event: ReactToggleEvent<HTMLDivElement>) => {
    const isNowOpen = event.newState === 'open';
    setOpen(isNowOpen);

    if (isNowOpen) {
      if (!supportsAnchorPositioning) {
        positionFallbackMenu();
      }
      if (enterItemRef.current !== null) {
        const where = enterItemRef.current;
        enterItemRef.current = null;
        focusItem(where);
      } else if (pointerOpenRef.current) {
        pointerOpenRef.current = false;
      }
    } else {
      enterItemRef.current = null;
      pointerOpenRef.current = false;
    }
  };

  // Tutup menu saat fokus pindah ke luar sistem menu, dan saat scroll/resize
  // jika posisi menu masih dikelola oleh JavaScript.
  useEffect(() => {
    if (!open) return;

    const close = () => closeMenu(false);
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        popoverRef.current?.contains(target) ||
        menuRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu(false);
    };

    document.addEventListener('focusin', onFocusIn);

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
      }
    };

    const needsManualScrollDismiss = !supportsPopover || !supportsAnchorPositioning;
    if (needsManualScrollDismiss) {
      window.addEventListener('resize', close);
      window.addEventListener('scroll', close, true);
    }
    if (!supportsPopover) {
      window.addEventListener('keydown', onKey);
    }

    return () => {
      document.removeEventListener('focusin', onFocusIn);
      if (needsManualScrollDismiss) {
        window.removeEventListener('resize', close);
        window.removeEventListener('scroll', close, true);
      }
      if (!supportsPopover) {
        window.removeEventListener('keydown', onKey);
      }
    };
  }, [open, closeMenu]);

  // Untuk mode fallback non-popover: fokus masuk setelah portal dirender.
  useEffect(() => {
    if (supportsPopover || !open || enterItemRef.current === null) return;
    const where = enterItemRef.current;
    enterItemRef.current = null;
    focusItem(where);
  }, [open, focusItem]);

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = enabledItems();
    if (items.length === 0) return;

    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    const current = currentIndex === -1 ? 0 : currentIndex;

    switch (event.key) {
      case 'ArrowDown':
        if (!supportsFocusGroup) {
          event.preventDefault();
          items[(current + 1) % items.length]?.focus({ preventScroll: true });
        }
        break;
      case 'ArrowUp':
        if (!supportsFocusGroup) {
          event.preventDefault();
          items[(current - 1 + items.length) % items.length]?.focus({ preventScroll: true });
        }
        break;
      case 'Home':
        event.preventDefault();
        items[0]?.focus({ preventScroll: true });
        break;
      case 'End':
        event.preventDefault();
        items[items.length - 1]?.focus({ preventScroll: true });
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        break;
      case 'Tab':
        // Tutup tanpa mencegah default: kembalikan fokus ke pemicu lebih dulu
        // agar urutan Tab lanjut dari posisi pemicu di dalam tabel.
        closeMenu(false);
        triggerRef.current?.focus();
        break;
      default:
        break;
    }
  };

  const renderMenuItems = () => (
    <div
      ref={menuRef}
      {...({ focusgroup: 'menu nomemory' } as Record<string, string>)}
      role={supportsFocusGroup ? undefined : 'menu'}
      aria-labelledby={triggerId}
      aria-orientation={supportsFocusGroup ? undefined : 'vertical'}
      onKeyDown={handleMenuKeyDown}
    >
      {actions.map((action) => (
        <button
          key={action.label}
          type="button"
          role={supportsFocusGroup ? undefined : 'menuitem'}
          disabled={action.disabled}
          onPointerMove={(event) => {
            if (!action.disabled && document.activeElement !== event.currentTarget) {
              event.currentTarget.focus({ preventScroll: true });
            }
          }}
          onClick={(event) => {
            const fromKeyboard = event.detail === 0;
            closeMenu(fromKeyboard);
            action.onSelect();
          }}
          className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium whitespace-nowrap outline-none disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer sm:text-sm sm:py-2 ${
            action.danger
              ? 'text-[var(--danger)] hover:bg-[var(--danger-bg)] focus-visible:bg-[var(--danger-bg)]'
              : 'text-[var(--text)] hover:bg-[var(--nav-hover-bg)] focus-visible:bg-[var(--nav-hover-bg)]'
          }`}
        >
          <span
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center"
            aria-hidden="true"
          >
            {action.icon}
          </span>
          <span>{action.label}</span>
        </button>
      ))}
    </div>
  );

  const invokerProps = supportsPopover
    ? supportsCommand
      ? ({ commandfor: menuId, command: 'toggle-popover' } as Record<string, string>)
      : ({ popoverTarget: menuId } as Record<string, string>)
    : {};

  return (
    <div className={`inline-flex justify-center ${triggerClassName ? 'items-stretch' : 'items-center'}`}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        {...invokerProps}
        onPointerDown={() => {
          pointerOpenRef.current = true;
        }}
        onClick={(event) => {
          const fromKeyboard = event.detail === 0;
          if (supportsPopover) {
            if (fromKeyboard) {
              pointerOpenRef.current = false;
              enterItemRef.current = open ? null : 'first';
            }
            return;
          }
          if (open) {
            closeMenu();
            return;
          }
          openFallbackMenu(fromKeyboard ? 'first' : null);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          const where = event.key === 'ArrowDown' ? 'first' : 'last';
          if (open) {
            focusItem(where);
          } else if (supportsPopover) {
            pointerOpenRef.current = false;
            enterItemRef.current = where;
            triggerRef.current?.click();
          } else {
            openFallbackMenu(where);
          }
        }}
        aria-label={label}
        title="Aksi"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        className={
          triggerClassName
            ? `inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] cursor-pointer ${triggerClassName}`
            : `inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text)] transition-colors hover:bg-[var(--nav-hover-bg)] aria-expanded:border-[var(--primary)]/40 aria-expanded:bg-[var(--nav-hover-bg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] cursor-pointer ${
                compact ? 'h-[34px] w-[34px] sm:h-[28px] sm:w-[28px]' : 'h-[34px] w-[34px]'
              }`
        }
      >
        <DotsThreeVertical size={compact ? 16 : 18} weight="bold" aria-hidden="true" />
      </button>

      {supportsPopover ? (
        <div
          ref={popoverRef}
          id={menuId}
          popover="auto"
          onToggle={handlePopoverToggle}
          className="table-row-actions-menu w-max min-w-[168px] max-w-[240px] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-1 shadow-[0_18px_40px_rgba(18,36,10,0.18)]"
        >
          {renderMenuItems()}
        </div>
      ) : open ? (
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[90]"
              onClick={() => closeMenu(false)}
              aria-hidden="true"
            />
            <div
              id={menuId}
              style={{ position: 'fixed', top: pos.top, left: pos.left }}
              className="z-[100] w-max min-w-[168px] max-w-[240px] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-1 shadow-[0_18px_40px_rgba(18,36,10,0.18)]"
            >
              {renderMenuItems()}
            </div>
          </>,
          document.body,
        )
      ) : null}
    </div>
  );
}
