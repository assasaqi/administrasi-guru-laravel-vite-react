import { CalendarBlank, CaretLeft, CaretRight } from '@phosphor-icons/react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseIsoDate(raw: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const probe = new Date(year, month, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month ||
    probe.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatDisplayDate(raw: string): string {
  const parsed = parseIsoDate(raw);
  if (!parsed) return '';
  return `${parsed.day} ${MONTH_SHORT[parsed.month]} ${parsed.year}`;
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

interface DatePickerInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

export function DatePickerInput({
  id,
  value,
  onChange,
  required = false,
  placeholder = 'Pilih tanggal',
  className = '',
  ariaLabel,
}: DatePickerInputProps) {
  const generatedId = useId();
  const triggerId = id ?? generatedId;
  const dialogId = useId();
  const requiredHintId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const todayIso = getTodayIso();
  const initialDate = parseIsoDate(value) ?? parseIsoDate(todayIso)!;

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialDate.year);
  const [viewMonth, setViewMonth] = useState(initialDate.month);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  useEffect(() => {
    const parsed = parseIsoDate(value);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }, [value]);

  const updatePosition = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const panelWidth = Math.min(304, window.innerWidth - 24);
    const panelHeight = 338;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < panelHeight && rect.top > panelHeight;
    const top = openUp
      ? Math.max(12, rect.top - panelHeight - 6)
      : Math.min(window.innerHeight - panelHeight - 12, rect.bottom + 6);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - panelWidth - 12));
    setCoords({ top, left });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleReposition = () => updatePosition();

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open]);

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;
    const total = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    return Array.from({ length: total }).map((_, idx) => {
      const d = new Date(viewYear, viewMonth, 1 - startOffset + idx);
      return {
        iso: toIsoDate(d.getFullYear(), d.getMonth(), d.getDate()),
        day: d.getDate(),
        isOutside: d.getMonth() !== viewMonth,
        isSunday: idx % 7 === 6,
      };
    });
  }, [viewYear, viewMonth]);

  const yearOptions = useMemo(() => {
    const base = new Date().getFullYear();
    const min = Math.min(base - 5, viewYear - 2);
    const max = Math.max(base + 5, viewYear + 2);
    const list: number[] = [];
    for (let y = min; y <= max; y++) list.push(y);
    return list;
  }, [viewYear]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const displayText = formatDisplayDate(value);

  return (
    <div className="relative">
      {/* Pembawa nilai + constraint native. Tidak disembunyikan dari AT agar
          saat submit gagal, pembaca layar tetap mengumumkan field ini invalid. */}
      <input
        type="text"
        tabIndex={-1}
        aria-label={ariaLabel ?? placeholder}
        required={required}
        value={value}
        onChange={() => {}}
        className="date-picker-native pointer-events-none absolute inset-0 h-full w-full opacity-0"
      />
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-describedby={required ? requiredHintId : undefined}
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onClick={() => {
          if (!open) {
            const parsed = parseIsoDate(value) ?? parseIsoDate(todayIso)!;
            setViewYear(parsed.year);
            setViewMonth(parsed.month);
          }
          setOpen((prev) => !prev);
        }}
        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-left text-sm transition-colors hover:border-[var(--border)] focus-visible:outline-2 focus-visible:outline-[var(--primary)] cursor-pointer ${className}`}
      >
        <span className={displayText ? 'text-[var(--text)]' : 'text-[var(--text-muted)]'}>
          {displayText || placeholder}
        </span>
        <CalendarBlank size={17} weight="duotone" className="shrink-0 text-[var(--primary)]" aria-hidden="true" />
      </button>

      {required ? (
        <span id={requiredHintId} className="visually-hidden">
          Wajib diisi
        </span>
      ) : null}

      {open ? (
        <div
          ref={panelRef}
          id={dialogId}
          role="dialog"
          aria-label="Pilih tanggal"
          style={{ top: coords.top, left: coords.left, width: 'min(304px, calc(100vw - 24px))' }}
          className="fixed z-50 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3.5 text-[var(--text)] shadow-[0_12px_32px_rgba(18,36,10,0.18),0_2px_8px_rgba(18,36,10,0.06)]"
        >
          <div className="mb-3 flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              <select
                aria-label="Bulan"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2 text-xs font-semibold"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Tahun"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2 text-xs font-semibold"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Bulan sebelumnya"
                onClick={goPrevMonth}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text)] cursor-pointer"
              >
                <CaretLeft size={14} weight="bold" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Bulan berikutnya"
                onClick={goNextMonth}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text)] cursor-pointer"
              >
                <CaretRight size={14} weight="bold" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold">
            {WEEKDAYS.map((day, idx) => (
              <div
                key={day}
                className={`py-1 ${idx === 6 ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'}`}
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const isSelected = cell.iso === value;
              const isToday = cell.iso === todayIso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    onChange(cell.iso);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  aria-label={cell.iso}
                  aria-pressed={isSelected}
                  className={`calendar-day flex h-9 w-full items-center justify-center rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--primary)] font-semibold text-white shadow-xs'
                      : isToday
                        ? 'border border-[var(--primary)] bg-[var(--nav-active-bg)]/40 font-semibold text-[var(--primary)]'
                        : cell.isOutside
                          ? 'text-[var(--text-muted)]/40 hover:bg-[var(--nav-hover-bg)]/60'
                          : cell.isSunday
                            ? 'text-[var(--danger)] hover:bg-[var(--nav-hover-bg)]'
                            : 'text-[var(--text)] hover:bg-[var(--nav-hover-bg)]'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-xs">
            {!required && value ? (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className="rounded-lg px-2.5 py-1.5 font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
              >
                Hapus
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => {
                const parsed = parseIsoDate(todayIso)!;
                setViewYear(parsed.year);
                setViewMonth(parsed.month);
                onChange(todayIso);
                setOpen(false);
                triggerRef.current?.focus();
              }}
              className="rounded-lg px-2.5 py-1.5 font-semibold text-[var(--primary)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Hari Ini
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
