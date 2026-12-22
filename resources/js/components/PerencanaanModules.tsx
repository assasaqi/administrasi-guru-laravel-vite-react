import {
  DOKUMEN_SEMESTER_OPTIONS,
  KALENDER_KATEGORI_OPTIONS,
  PENILAIAN_JENIS_OPTIONS,
  PERENCANAAN_JENIS_OPTIONS,
  SEMESTER_OPTIONS,
  TAHUN_PELAJARAN_OPTIONS,
  safeHttpUrl,
  type DokumenModuleItem,
  type KalenderItem,
  type RpeItem,
  type RpePlanItem,
  type UserSession,
} from '@madrasah/shared';
import {
  ArrowsClockwise,
  CalendarDots,
  CaretDown,
  Check,
  CircleNotch,
  Eye,
  Link as LinkIcon,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  Printer,
  SlidersHorizontal,
  Sparkle,
  Trash,
} from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { extractPlainText } from '../lib/docTextFormat';
import { useKelasOptions, useLembagaProfil, usePeriodeFilter, withCurrentOption } from '../lib/useLembagaData';
import { useQueryTab } from '../lib/useQueryTab';
import { useConfirm } from './ConfirmDialog';
import { DataTable } from './DataTable';
import { DatePickerInput } from './DatePickerInput';
import { DocPreviewModal } from './DocPreviewModal';
import { RichDocContent, RichTextField } from './DocRichEditor';
import { FileUploadField } from './FileUploadField';
import { ModalDialog } from './ModalDialog';
import { DocIdentity } from './PelaksanaanShared';
import { PeriodeFilterSelects, PrintKop, PrintSignature } from './PerangkatShared';
import { TableRowActions } from './TableRowActions';
import { PenilaianDocument, PenilaianListDocument } from './PenilaianShared';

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

const KALENDER_VIEW_VALUES = ['year', 'agenda'] as const;
const KISI_TAB_VALUES = ['kisi', 'bank'] as const;

const RPE_MONTH_ORDER: Record<string, number> = {
  Juli: 1,
  Agustus: 2,
  September: 3,
  Oktober: 4,
  November: 5,
  Desember: 6,
  Januari: 7,
  Februari: 8,
  Maret: 9,
  April: 10,
  Mei: 11,
  Juni: 12,
};

/** Bulan yang termasuk satu semester (Ganjil: Jul–Des, Genap: Jan–Jun). */
function monthsForSemester(semester: 'Ganjil' | 'Genap'): string[] {
  return semester === 'Genap'
    ? ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni']
    : ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
}

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function nextDateStr(value: string): string {
  const d = new Date(`${value}T00:00:00`);
  d.setDate(d.getDate() + 1);
  return toDateStr(d);
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** "2026-12-01" -> "1 Des 2026"; tanggal rusak dibiarkan apa adanya. */
function formatTanggalIndo(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  if (!m) return value || '-';
  return `${Number(m[3])} ${MONTH_SHORT[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

function formatRange(mulai: string, selesai: string): string {
  if (!selesai || selesai === mulai) return formatTanggalIndo(mulai);
  return `${formatTanggalIndo(mulai)} – ${formatTanggalIndo(selesai)}`;
}

function categoryColor(kat: string): string {
  const low = kat.toLowerCase();
  if (low.includes('libur')) return 'bg-red-100 text-red-700 border-red-300';
  if (low.includes('ujian') || low.includes('asesmen'))
    return 'bg-amber-100 text-amber-800 border-amber-300';
  if (low.includes('efektif')) return 'bg-emerald-100 text-emerald-700 border-emerald-300';
  if (low.includes('kegiatan')) return 'bg-sky-100 text-sky-700 border-sky-300';
  return 'bg-slate-100 text-slate-700 border-slate-300';
}

/** Hitung statistik hari efektif, libur, ujian/kegiatan, dan jumlah agenda dalam rentang tanggal. */
function computeKalenderStats(items: KalenderItem[], rangeStart: string, rangeEnd: string) {
  const matched = items.filter((ev) => {
    const s = ev.tanggalMulai;
    const e = ev.tanggalSelesai || s;
    return s && e >= rangeStart && s <= rangeEnd;
  });

  const holidayDays = new Set<string>();
  const activityDays = new Set<string>();

  for (const ev of matched) {
    if (ev.kategori === 'Hari Efektif') continue;
    const eventEnd = ev.tanggalSelesai || ev.tanggalMulai;
    const last = eventEnd > rangeEnd ? rangeEnd : eventEnd;
    let d = ev.tanggalMulai < rangeStart ? rangeStart : ev.tanggalMulai;

    while (d <= last) {
      if (new Date(`${d}T00:00:00`).getDay() !== 0) {
        if (ev.kategori === 'Hari Libur / Cuti') {
          holidayDays.add(d);
        } else {
          activityDays.add(d);
        }
      }
      d = nextDateStr(d);
    }
  }

  let schoolDays = 0;
  for (let d = rangeStart; d <= rangeEnd; d = nextDateStr(d)) {
    if (new Date(`${d}T00:00:00`).getDay() !== 0) {
      schoolDays++;
    }
  }

  const libur = holidayDays.size;
  const kegiatan = [...activityDays].filter((d) => !holidayDays.has(d)).length;
  const efektif = Math.max(0, schoolDays - libur - kegiatan);

  return { efektif, libur, kegiatan, agenda: matched.length };
}

export function KalenderView({
  canManage = false,
  user,
}: {
  canManage?: boolean;
  user?: UserSession;
} = {}) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const query = useQuery({ queryKey: ['kalender'], queryFn: () => api.listKalender() });
  const { profil, isLoaded, tahunPelajaranAktif, semesterAktif, tahunOptions } = useLembagaProfil();

  const now = new Date();
  const todayStr = toDateStr(now);
  const [viewMode, setViewMode] = useQueryTab('kalender_tab', 'year', KALENDER_VIEW_VALUES);
  const [filterTp, setFilterTp] = useState(tahunPelajaranAktif);
  const [filterSem, setFilterSem] = useState<'Ganjil' | 'Genap'>(semesterAktif);

  const syncedProfilRef = useRef(false);
  useEffect(() => {
    if (isLoaded && !syncedProfilRef.current) {
      syncedProfilRef.current = true;
      setFilterTp(tahunPelajaranAktif);
      setFilterSem(semesterAktif);
    }
  }, [isLoaded, tahunPelajaranAktif, semesterAktif]);

  const semesterStartYear = Number((filterTp || '').slice(0, 4)) || now.getFullYear();
  const monthYear = (mIdx: number) => (mIdx < 6 ? semesterStartYear + 1 : semesterStartYear);

  const period = useMemo(() => {
    if (filterSem === 'Ganjil') {
      return {
        start: `${semesterStartYear}-07-01`,
        end: `${semesterStartYear}-12-31`,
        months: [6, 7, 8, 9, 10, 11],
        label: `Semester Ganjil ${filterTp}`,
      };
    }
    return {
      start: `${semesterStartYear + 1}-01-01`,
      end: `${semesterStartYear + 1}-06-30`,
      months: [0, 1, 2, 3, 4, 5],
      label: `Semester Genap ${filterTp}`,
    };
  }, [filterSem, filterTp, semesterStartYear]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [previewItem, setPreviewItem] = useState<KalenderItem | null>(null);
  const [form, setForm] = useState({
    tanggalMulai: todayStr,
    tanggalSelesai: todayStr,
    judul: '',
    kategori: KALENDER_KATEGORI_OPTIONS[0] as string,
    keterangan: '',
  });

  const panelRef = useRef<HTMLDivElement | null>(null);

  /** Ganti tampilan; efek di bawah menggulir panel ke atas setelah isi baru terpasang. */
  const switchView = (mode: 'year' | 'agenda') => {
    setViewMode(mode);
  };

  const firstViewRender = useRef(true);
  useEffect(() => {
    if (firstViewRender.current) {
      firstViewRender.current = false;
      return;
    }
    const el = panelRef.current;
    if (!el) return;
    // Hanya gulir kalau panel sudah terlewat ke atas layar; kalau masih terlihat, jangan menggeser halaman.
    if (el.getBoundingClientRect().top < 64) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [viewMode]);

  const openAddOnDate = (dateStr: string) => {
    setEditingId(null);
    setForm({
      tanggalMulai: dateStr,
      tanggalSelesai: dateStr,
      judul: '',
      kategori: KALENDER_KATEGORI_OPTIONS[0],
      keterangan: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: KalenderItem) => {
    setEditingId(item.id);
    setForm({
      tanggalMulai: item.tanggalMulai,
      tanggalSelesai: item.tanggalSelesai || item.tanggalMulai,
      judul: item.judul,
      kategori: item.kategori || KALENDER_KATEGORI_OPTIONS[0],
      keterangan: item.keterangan || '',
    });
    setModalOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () =>
      editingId !== null ? api.updateKalender(editingId, form) : api.createKalender(form),
    onSuccess: () => {
      setModalOpen(false);
      setEditingId(null);
      void qc.invalidateQueries({ queryKey: ['kalender'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const delMut = useMutation({
    mutationFn: (id: number) => api.deleteKalender(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['kalender'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const allItems = query.data?.items ?? [];

  const { rangeStart, rangeEnd, listTitle } = useMemo(
    () => ({
      rangeStart: period.start,
      rangeEnd: period.end,
      listTitle: `Daftar Agenda ${period.label}`,
    }),
    [period.start, period.end, period.label],
  );

  const periodItems = useMemo(
    () =>
      allItems
        .filter((ev) => {
          const s = ev.tanggalMulai;
          const e = ev.tanggalSelesai || s;
          return s && e >= rangeStart && s <= rangeEnd;
        })
        .sort((a, b) => a.tanggalMulai.localeCompare(b.tanggalMulai)),
    [allItems, rangeStart, rangeEnd],
  );

  /** Rekap agenda satu semester untuk lampiran cetak (bukan hanya bulan aktif). */
  const semesterItems = useMemo(
    () =>
      allItems
        .filter((ev) => {
          const s = ev.tanggalMulai;
          const e = ev.tanggalSelesai || s;
          return s && e >= period.start && s <= period.end;
        })
        .sort((a, b) => a.tanggalMulai.localeCompare(b.tanggalMulai)),
    [allItems, period.start, period.end],
  );

  /**
   * Statistik dihitung per hari (bukan per baris agenda): hari sekolah
   * Senin–Sabtu dikurangi hari yang tertutup agenda libur/ujian/kegiatan.
   */
  const stats = useMemo(
    () => computeKalenderStats(periodItems, rangeStart, rangeEnd),
    [periodItems, rangeStart, rangeEnd],
  );

  const yearStats = useMemo(
    () => computeKalenderStats(allItems, `${semesterStartYear}-07-01`, `${semesterStartYear + 1}-06-30`),
    [allItems, semesterStartYear],
  );

  const defaultAddDate = useMemo(() => {
    if (todayStr >= rangeStart && todayStr <= rangeEnd) {
      return todayStr;
    }
    return rangeStart;
  }, [todayStr, rangeStart, rangeEnd]);

  const cols = useMemo<ColumnDef<KalenderItem, unknown>[]>(
    () => [
      {
        id: 'tanggal',
        header: 'Tanggal',
        meta: { printWidth: '13%' },
        accessorFn: (r) => formatRange(r.tanggalMulai, r.tanggalSelesai),
        cell: ({ getValue }) => (
          <span className="whitespace-nowrap text-xs">{String(getValue() ?? '-')}</span>
        ),
      },
      { accessorKey: 'judul', header: 'Judul Kegiatan', meta: { printWidth: '26%' } },
      { accessorKey: 'kategori', header: 'Kategori', meta: { printWidth: '13%' } },
      {
        accessorKey: 'keterangan',
        header: 'Keterangan',
        meta: { printWidth: '48%' },
        cell: ({ row }) => (
          <div className="max-w-xs line-clamp-2 text-xs" title={row.original.keterangan || undefined}>
            {row.original.keterangan || '-'}
          </div>
        ),
      },
      {
        id: 'aksi',
        header: 'Aksi',
        enableSorting: false,
        meta: { printHidden: true },
        cell: ({ row }: { row: { original: KalenderItem } }) => (
          <TableRowActions
            label={`Aksi agenda ${row.original.judul}`}
            actions={[
              {
                label: 'Lihat',
                icon: <Eye size={15} aria-hidden="true" />,
                onSelect: () => setPreviewItem(row.original),
              },
              ...(canManage && row.original.bisaEdit
                ? [
                    {
                      label: 'Edit',
                      icon: <PencilSimple size={15} aria-hidden="true" />,
                      onSelect: () => openEdit(row.original),
                    },
                    {
                      label: 'Hapus',
                      danger: true,
                      disabled: delMut.isPending,
                      icon:
                        delMut.isPending && delMut.variables === row.original.id ? (
                          <CircleNotch size={15} weight="bold" className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Trash size={15} aria-hidden="true" />
                        ),
                      onSelect: async () => {
                        const yakin = await confirm({
                          title: 'Hapus agenda?',
                          description: `Agenda "${row.original.judul}" akan dihapus dari kalender pendidikan.`,
                        });
                        if (yakin) {
                          delMut.mutate(row.original.id);
                        }
                      },
                    },
                  ]
                : []),
            ]}
          />
        ),
      },
    ],
    [delMut, canManage],
  );

  const tabButtons = (
    <>
      {(
        [
          ['year', 'Kalender'],
          ['agenda', 'Daftar Agenda'],
        ] as const
      ).map(([mode, label]) => {
        const active = viewMode === mode;
        return (
          <button
            key={mode}
            type="button"
            aria-pressed={active}
            onClick={() => switchView(mode)}
            className={`inline-flex min-h-[42px] items-center justify-center rounded-xl px-4 text-sm transition-colors cursor-pointer max-sm:min-h-[44px] ${
              active
                ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] font-semibold'
                : 'text-[var(--text-muted)] font-medium hover:bg-[var(--nav-hover-bg)]'
            }`}
          >
            {label}
          </button>
        );
      })}
    </>
  );

  const renderMonthCard = (mIdx: number, compactPrint = false) => {
    const mYear = monthYear(mIdx);
    const mName = MONTH_NAMES[mIdx];
    const mFirst = new Date(mYear, mIdx, 1);
    const mDays = new Date(mYear, mIdx + 1, 0).getDate();
    const mStart = `${mYear}-${String(mIdx + 1).padStart(2, '0')}-01`;
    const mEnd = `${mYear}-${String(mIdx + 1).padStart(2, '0')}-${String(mDays).padStart(2, '0')}`;
    const mEvents = allItems.filter((ev) => {
      const s = ev.tanggalMulai;
      const e = ev.tanggalSelesai || s;
      return s && e >= mStart && s <= mEnd;
    });
    const offset = (mFirst.getDay() + 6) % 7;
    const totalCells = Math.ceil((offset + mDays) / 7) * 7;

    return (
      <div
        key={mIdx}
        className={`rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface)] ${
          compactPrint ? 'p-1.5 print:break-inside-avoid print:rounded-none print:border-black print:p-1' : 'p-2 sm:p-3'
        }`}
      >
        <div className={`flex items-center justify-between gap-1 ${compactPrint ? 'mb-0.5' : 'mb-1.5 sm:mb-2'}`}>
          <h3
            className={`flex-1 font-semibold text-[var(--text)] ${
              compactPrint ? 'px-0.5 text-[8.5pt] text-black' : 'px-1 py-0.5 text-[0.8rem] sm:px-1.5 sm:text-[0.95rem]'
            }`}
          >
            {mName} {mYear}
          </h3>
          {mEvents.length > 0 ? (
            <span
              className={
                compactPrint
                  ? 'text-[7pt] text-black/75'
                  : 'hidden text-xs text-[var(--text-muted)] sm:inline'
              }
            >
              {mEvents.length} agenda
            </span>
          ) : null}
        </div>

        <div className={`grid grid-cols-7 text-center ${compactPrint ? 'gap-[1px]' : 'gap-0.5'}`}>
          {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((w, wIdx) => (
            <div
              key={wIdx}
              className={`font-semibold ${
                compactPrint
                  ? `py-[1px] text-[6.5pt] ${wIdx === 6 ? 'text-red-700' : 'text-black'}`
                  : `py-0.5 text-[0.5rem] sm:py-1 sm:text-[0.68rem] ${wIdx === 6 ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'}`
              }`}
            >
              {w}
            </div>
          ))}
          {Array.from({ length: totalCells }).map((_, cIdx) => {
            const dObj = new Date(mYear, mIdx, 1 - offset + cIdx);
            const isOut = dObj.getMonth() !== mIdx;
            const dStr = toDateStr(dObj);
            const isToday = dStr === todayStr;
            const isSun = cIdx % 7 === 6;
            const dayEvs = isOut
              ? []
              : mEvents.filter(
                  (ev) => dStr >= ev.tanggalMulai && dStr <= (ev.tanggalSelesai || ev.tanggalMulai),
                );

            return (
              <button
                key={cIdx}
                type="button"
                disabled={isOut || !canManage || compactPrint}
                title={
                  dayEvs.length > 0
                    ? dayEvs.map((ev) => ev.judul).join(', ')
                    : canManage
                      ? `Tambah agenda pada ${dStr}`
                      : formatTanggalIndo(dStr)
                }
                onClick={() => {
                  if (!isOut && canManage && !compactPrint) openAddOnDate(dStr);
                }}
                className={`calendar-day relative flex items-center justify-center transition-colors ${
                  compactPrint ? 'h-[18px] rounded-[2px] text-[7.5pt]' : 'h-[24px] rounded-md text-[0.66rem] sm:h-[30px] sm:text-[0.78rem]'
                } ${
                  isOut
                    ? compactPrint
                      ? 'text-fern-200 cursor-default'
                      : 'text-[var(--text-muted)]/35 cursor-default'
                    : dayEvs.length > 0
                      ? `font-semibold border ${categoryColor(dayEvs[0].kategori)} ${canManage && !compactPrint ? 'cursor-pointer hover:brightness-95' : 'cursor-default'}`
                      : isToday
                        ? compactPrint
                          ? 'font-semibold text-black ring-1 ring-black cursor-default'
                          : 'bg-[var(--primary)] text-white font-semibold ring-1 ring-[var(--primary)] cursor-default'
                        : isSun
                          ? `border ${compactPrint ? 'text-red-700 border-red-200 bg-red-50/60' : 'text-red-700 border-red-200 bg-red-50'} ${canManage && !compactPrint ? 'hover:bg-red-100 cursor-pointer' : 'cursor-default'}`
                          : `border ${compactPrint ? 'text-emerald-800 border-emerald-200 bg-emerald-50/40' : 'text-emerald-800 border-emerald-200 bg-emerald-50'} ${canManage && !compactPrint ? 'hover:bg-emerald-100 cursor-pointer' : 'cursor-default'}`
                }`}
              >
                {dObj.getDate()}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="kalender-print space-y-6 print:space-y-1.5">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 8mm 10mm; }
          .kalender-print .print-kop { margin-bottom: 4px; }
          .kalender-print .print-kop > div { padding-bottom: 4px; }
          .kalender-print .print-kop h2 { margin-top: 4px; font-size: 10.5pt; }
          .kalender-print .print-kop p { line-height: 1.25; }
          .kalender-print .kalender-sem-grid {
            display: grid;
            grid-template-columns: repeat(6, minmax(0, 1fr));
            gap: 6px;
          }
          .kalender-print .kalender-sem-block { break-inside: avoid; page-break-inside: avoid; }
          .kalender-print .print-signature { margin-top: 6px; font-size: 9.5pt; }
          .kalender-print .print-signature .h-16 { height: 34px; }
        }
      `}</style>
      <div className="no-print">
        <h1 className="text-[13px] font-medium">Kalender Pendidikan Madrasah</h1>
      </div>

      <div className="no-print grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {[
          { label: 'Hari Efektif', val: stats.efektif },
          { label: 'Hari Libur / Cuti', val: stats.libur },
          { label: 'Hari Ujian & Kegiatan', val: stats.kegiatan },
          { label: 'Agenda', val: stats.agenda },
        ].map((s) => (
          <div
            key={s.label}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-2 shadow-[var(--shadow)] sm:rounded-2xl sm:p-4"
          >
            <div className="text-[9px] leading-tight text-[var(--text-muted)] sm:text-xs">{s.label}</div>
            <div className="mt-0.5 text-base font-semibold text-[var(--primary)] sm:mt-1 sm:text-2xl">{s.val}</div>
          </div>
        ))}
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-center">
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:justify-center">
          <div
            role="group"
            aria-label="Pilih tampilan kalender"
            className="hidden flex-wrap items-center gap-2 sm:flex"
          >
            {tabButtons}
          </div>
          <div className="filter-row-scroll max-sm:mx-auto">
          <select
            aria-label="Tahun pelajaran"
            value={filterTp}
            onChange={(e) => setFilterTp(e.target.value)}
            className="select-tahun-semester min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-[var(--text)]"
          >
            {withCurrentOption(tahunOptions, filterTp).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            aria-label="Semester"
            value={filterSem}
            onChange={(e) => setFilterSem(e.target.value as 'Ganjil' | 'Genap')}
            className="select-tahun-semester min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-[var(--text)]"
          >
            <option value="Ganjil">Ganjil (Jul–Des)</option>
            <option value="Genap">Genap (Jan–Jun)</option>
          </select>
          </div>
        </div>
        <div className="action-row-scroll max-sm:mx-auto">
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-action-icon inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
          >
            <Printer size={16} aria-hidden="true" />
            <span>Cetak</span>
          </button>
          {canManage ? (
            <button
              type="button"
              onClick={() => openAddOnDate(defaultAddDate)}
              className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <Plus size={16} weight="bold" />
              <span>Tambah Agenda</span>
            </button>
          ) : null}
        </div>
      </div>

      <PrintKop
        profil={profil}
        title={viewMode === 'year' ? 'Kalender Pendidikan' : 'Daftar Agenda Kalender Pendidikan'}
        subtitle={
          viewMode === 'year'
            ? `Tahun Pelajaran ${filterTp} (Semester Ganjil & Genap)`
            : `Tahun Pelajaran ${filterTp} — Semester ${filterSem}`
        }
      />

      {(() => {
        const s = viewMode === 'year' ? yearStats : stats;
        return (
          <div className="print-only border-y border-black/40 py-0.5 text-center text-[8.5pt] text-black">
            <span className="font-semibold">Hari Efektif:</span> {s.efektif} hari
            {'  •  '}
            <span className="font-semibold">Hari Libur / Cuti:</span> {s.libur} hari
            {'  •  '}
            <span className="font-semibold">Hari Ujian &amp; Kegiatan:</span> {s.kegiatan} hari
            {'  •  '}
            <span className="font-semibold">Total Agenda:</span> {s.agenda} agenda
          </div>
        );
      })()}

      <div
        ref={panelRef}
        className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3 shadow-[var(--shadow)] sm:p-5 print:space-y-1.5 print:rounded-none print:border-0 print:bg-transparent print:p-0 print:shadow-none"
      >
        <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-3 sm:hidden">
          <div
            role="group"
            aria-label="Pilih tampilan kalender"
            className="flex flex-wrap items-center gap-2"
          >
            {tabButtons}
          </div>
        </div>

        {viewMode === 'year' ? (
          <>
          <div className="no-print grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(245px,1fr))] sm:gap-4">
            {period.months.map((mIdx) => renderMonthCard(mIdx, false))}
          </div>
          <div className="print-only space-y-1.5">
            <div className="kalender-sem-block">
              <h3 className="mb-0.5 text-[8.5pt] font-bold uppercase tracking-wide text-black">
                Semester Ganjil (Juli – Desember {semesterStartYear})
              </h3>
              <div className="kalender-sem-grid">
                {[6, 7, 8, 9, 10, 11].map((mIdx) => renderMonthCard(mIdx, true))}
              </div>
            </div>
            <div className="kalender-sem-block">
              <h3 className="mb-0.5 text-[8.5pt] font-bold uppercase tracking-wide text-black">
                Semester Genap (Januari – Juni {semesterStartYear + 1})
              </h3>
              <div className="kalender-sem-grid">
                {[0, 1, 2, 3, 4, 5].map((mIdx) => renderMonthCard(mIdx, true))}
              </div>
            </div>
          </div>
          <div className="-mx-3 flex flex-nowrap items-center gap-1 overflow-x-auto border-t border-[var(--border-subtle)] px-3 pt-3 sm:-mx-5 sm:flex-wrap sm:gap-x-1.5 sm:overflow-visible sm:px-5 print:mx-0 print:flex-wrap print:gap-2 print:overflow-visible print:border-black/40 print:px-0 print:pt-1">
            <span className="hidden text-[10px] font-semibold text-[var(--text-muted)] sm:inline print:inline print:text-[8pt] print:text-black">
              Keterangan:
            </span>
            {['Hari Efektif', 'Ujian / Asesmen', 'Kegiatan Madrasah', 'Hari Libur / Cuti'].map((kat) => (
              <span
                key={kat}
                className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-1 py-[1px] text-[9px] leading-4 font-medium sm:px-1.5 sm:text-[10px] print:px-2 print:text-[7.5pt] ${categoryColor(kat)}`}
              >
                {kat}
              </span>
            ))}
          </div>
          </>
        ) : (
          <div className="pt-2 print:pt-0">
            <DataTable
              title={listTitle}
              data={periodItems}
              columns={cols}
              searchPlaceholder="Cari agenda kalender..."
              hideHeaderOnPrint
              emptyMessage="Belum ada agenda pada periode ini."
            />
          </div>
        )}
      </div>

      <PrintSignature
        profil={profil}
        user={user}
        signerLabel="Penyusun"
        dateLabel={formatTanggalIndo(todayStr)}
      />

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId !== null ? 'Edit Agenda Kalender' : 'Tambah Agenda Kalender'}
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            saveMut.mutate();
          }}
          className="space-y-4"
        >
          {saveMut.error ? (
            <p role="alert" className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
              {saveMut.error.message}
            </p>
          ) : null}
          <div className="form-grid-2">
            <div className="form-field">
              <label htmlFor="kalender-tanggal-mulai" className="form-label">
                Tanggal Mulai *
              </label>
              <DatePickerInput
                id="kalender-tanggal-mulai"
                required
                value={form.tanggalMulai}
                onChange={(val) => setForm({ ...form, tanggalMulai: val })}
              />
            </div>
            <div className="form-field">
              <label htmlFor="kalender-tanggal-selesai" className="form-label">
                Tanggal Selesai
              </label>
              <DatePickerInput
                id="kalender-tanggal-selesai"
                value={form.tanggalSelesai}
                onChange={(val) => setForm({ ...form, tanggalSelesai: val })}
              />
            </div>
          </div>

          <label className="form-field">
            <span className="form-label">Kategori *</span>
            <select
              value={form.kategori}
              onChange={(e) => setForm({ ...form, kategori: e.target.value })}
              className="form-control"
            >
              {KALENDER_KATEGORI_OPTIONS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span className="form-label">Judul Kegiatan / Agenda *</span>
            <input
              required
              placeholder="Contoh: Penilaian Sumatif Akhir Semester (SAS)"
              value={form.judul}
              onChange={(e) => setForm({ ...form, judul: e.target.value })}
              className="form-control"
            />
          </label>

          <label className="form-field">
            <span className="form-label">Keterangan</span>
            <input
              placeholder="Catatan tambahan (opsional)"
              value={form.keterangan}
              onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
              className="form-control"
            />
          </label>

          <div className="form-actions">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[44px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saveMut.isPending}
              className="min-h-[44px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              {saveMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <DocPreviewModal
        open={previewItem !== null}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.judul || 'Detail Agenda Kalender'}
        subtitle={`Kalender Pendidikan · ${filterTp}`}
        meta={
          previewItem
            ? [
                {
                  label: 'Tanggal',
                  value: formatRange(previewItem.tanggalMulai, previewItem.tanggalSelesai),
                },
                { label: 'Kategori', value: previewItem.kategori || '-' },
              ]
            : []
        }
        sections={
          previewItem
            ? [
                {
                  fields: [
                    { label: 'Keterangan', value: previewItem.keterangan || '-' },
                  ],
                },
              ]
            : []
        }
        onEdit={
          previewItem && canManage && previewItem.bisaEdit
            ? () => openEdit(previewItem)
            : undefined
        }
        onPrint={() => window.print()}
      />
    </div>
  );
}

export function RpeView({ user }: { user: UserSession }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const {
    profil,
    isLoaded: profilLoaded,
    tahunPelajaranAktif,
    semesterAktif,
    tahunOptions,
  } = useLembagaProfil();
  const syncedProfilRef = useRef(false);
  const query = useQuery({ queryKey: ['rpe'], queryFn: () => api.listRpe() });
  const [filterTp, setFilterTp] = useState<string>(tahunPelajaranAktif);
  const [filterSem, setFilterSem] = useState<'Ganjil' | 'Genap'>(semesterAktif);
  const [jpPerPekan, setJpPerPekan] = useState(2);
  const [jpInfo, setJpInfo] = useState<{
    sumber: 'mapel' | 'jadwal' | 'manual';
    jpManual: number;
    mapel: { nama: string; jjm: number } | null;
    jadwal: { jp: number; entri: number; mapel: number; kelas: number };
    selisihJadwal: boolean;
  } | null>(null);

  const settingsQuery = useQuery({
    queryKey: ['rpe', 'pengaturan', filterTp, filterSem],
    queryFn: () => api.getRpeSettings({ tahunPelajaran: filterTp, semester: filterSem }),
    enabled: Boolean(filterTp),
  });

  useEffect(() => {
    if (settingsQuery.data) {
      const data = settingsQuery.data;
      setJpPerPekan(Math.max(1, Math.min(40, data.jpPerPekan || 2)));
      setJpInfo({
        sumber: data.sumber,
        jpManual: data.jpManual,
        mapel: data.mapel,
        jadwal: data.jadwal,
        selisihJadwal: data.selisihJadwal,
      });
    }
  }, [settingsQuery.data]);

  useEffect(() => {
    if (profilLoaded && !syncedProfilRef.current) {
      syncedProfilRef.current = true;
      setFilterTp(tahunPelajaranAktif);
      setFilterSem(semesterAktif);
    }
  }, [profilLoaded, tahunPelajaranAktif, semesterAktif]);

  const [modalOpen, setModalOpen] = useState(false);
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [configJp, setConfigJp] = useState(2);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [previewItem, setPreviewItem] = useState<RpeItem | null>(null);
  const [planPreview, setPlanPreview] = useState<RpePlanItem | null>(null);
  const [form, setForm] = useState({
    tahunPelajaran: tahunPelajaranAktif,
    semester: semesterAktif,
    bulan: monthsForSemester(semesterAktif)[0],
    jumlahPekan: 4,
    pekanTidakEfektif: 0,
    keterangan: '',
  });

  const openConfigModal = () => {
    saveSettingsMut.reset();
    setConfigJp(settingsQuery.data?.jpManual ?? jpPerPekan);
    setConfigModalOpen(true);
  };

  const openAdd = () => {
    saveMut.reset();
    genMut.reset();
    previewMut.reset();
    setPlanPreview(null);
    setEditingId(null);
    const bulanSemester = monthsForSemester(filterSem);
    const sudahDipakai = new Set(
      (query.data?.items ?? [])
        .filter((item) => item.tahunPelajaran === filterTp && item.semester === filterSem)
        .map((item) => item.bulan.toLowerCase()),
    );
    const bulanKosong = bulanSemester.find((bulan) => !sudahDipakai.has(bulan.toLowerCase()));
    setForm({
      tahunPelajaran: filterTp,
      semester: filterSem,
      bulan: bulanKosong ?? bulanSemester[0],
      jumlahPekan: 4,
      pekanTidakEfektif: 0,
      keterangan: '',
    });
    setModalOpen(true);
  };

  const openEdit = (r: RpeItem) => {
    saveMut.reset();
    genMut.reset();
    previewMut.reset();
    setPlanPreview(null);
    setEditingId(r.id);
    setForm({
      tahunPelajaran: r.tahunPelajaran,
      semester: r.semester,
      bulan: r.bulan,
      jumlahPekan: r.jumlahPekan,
      pekanTidakEfektif: r.pekanTidakEfektif,
      keterangan: r.keterangan || '',
    });
    setModalOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () => (editingId !== null ? api.updateRpe(editingId, form) : api.createRpe(form)),
    onSuccess: () => {
      setModalOpen(false);
      setEditingId(null);
      void qc.invalidateQueries({ queryKey: ['rpe'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const saveSettingsMut = useMutation({
    mutationFn: (payload: {
      tahunPelajaran: string;
      semester: 'Ganjil' | 'Genap';
      jpPerPekan: number;
    }) => api.saveRpeSettings(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['rpe', 'pengaturan'] });
    },
  });

  const genMut = useMutation({
    mutationFn: (payload: {
      tahunPelajaran: string;
      semester: 'Ganjil' | 'Genap';
      timpa?: boolean;
    }) => api.generateRpe(payload),
    onSuccess: (_data, vars) => {
      setFilterTp(vars.tahunPelajaran);
      setFilterSem(vars.semester);
      setModalOpen(false);
      setEditingId(null);
      void qc.invalidateQueries({ queryKey: ['rpe'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const previewMut = useMutation({
    mutationFn: (payload: { tahunPelajaran: string; semester: 'Ganjil' | 'Genap'; bulan: string }) =>
      api.previewRpe(payload),
    onSuccess: (data) => {
      const item = data.items[0] ?? null;
      setPlanPreview(item);
      if (!item) {
        return;
      }
      setForm((prev) => ({
        ...prev,
        jumlahPekan: item.jumlahPekan,
        pekanTidakEfektif: item.pekanTidakEfektif,
        keterangan: item.keterangan,
      }));
    },
  });

  const delMut = useMutation({
    mutationFn: (id: number) => api.deleteRpe(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['rpe'] }),
  });

  const filteredRpe = useMemo(
    () =>
      (query.data?.items ?? [])
        .filter((item) => item.tahunPelajaran === filterTp && item.semester === filterSem)
        .sort((a, b) => (RPE_MONTH_ORDER[a.bulan] ?? 99) - (RPE_MONTH_ORDER[b.bulan] ?? 99)),
    [query.data?.items, filterTp, filterSem],
  );

  const summary = useMemo(() => {
    let totalPekan = 0;
    let nonEfektif = 0;
    let efektif = 0;
    for (const r of filteredRpe) {
      totalPekan += r.jumlahPekan;
      nonEfektif += r.pekanTidakEfektif;
      efektif += r.pekanEfektif;
    }
    return {
      totalPekan,
      nonEfektif,
      efektif,
      totalJp: efektif * Math.max(1, jpPerPekan),
    };
  }, [filteredRpe, jpPerPekan]);

  const usedMonths = useMemo(() => {
    const items = query.data?.items ?? [];
    return new Set(
      items
        .filter(
          (item) =>
            item.tahunPelajaran === form.tahunPelajaran &&
            item.semester === form.semester &&
            item.id !== editingId,
        )
        .map((item) => item.bulan.toLowerCase()),
    );
  }, [query.data?.items, form.tahunPelajaran, form.semester, editingId]);

  const bulanBentrok = editingId === null && usedMonths.has(form.bulan.toLowerCase());

  const printDate = useMemo(
    () =>
      new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    [],
  );

  const cols = useMemo<ColumnDef<RpeItem, unknown>[]>(
    () => [
      {
        id: 'no',
        header: 'No',
        enableSorting: false,
        meta: { printWidth: '5%' },
        cell: ({ row }) => row.index + 1,
      },
      { accessorKey: 'bulan', header: 'Bulan', meta: { printWidth: '11%' } },
      {
        accessorKey: 'jumlahPekan',
        header: 'Jumlah Pekan',
        meta: { printWidth: '11%' },
        cell: ({ row }) => `${row.original.jumlahPekan} pekan`,
      },
      {
        accessorKey: 'pekanTidakEfektif',
        header: 'Tidak Efektif',
        meta: { printWidth: '12%' },
        cell: ({ row }) => `${row.original.pekanTidakEfektif} pekan`,
      },
      {
        accessorKey: 'pekanEfektif',
        header: 'Pekan Efektif',
        meta: { printWidth: '12%' },
        cell: ({ row }) => (
          <span className="font-semibold text-[var(--primary)]">{row.original.pekanEfektif} pekan</span>
        ),
      },
      {
        id: 'jpEfektif',
        header: 'JP Efektif',
        enableSorting: false,
        meta: { printWidth: '11%' },
        cell: ({ row }) => (
          <span className="font-semibold text-[var(--primary)]">
            {row.original.pekanEfektif * Math.max(1, jpPerPekan)} JP
          </span>
        ),
      },
      {
        accessorKey: 'keterangan',
        header: 'Keterangan',
        meta: { printWidth: '38%' },
        cell: ({ row }) => (
          <div className="max-w-xs whitespace-normal text-xs print:max-w-none">
            {row.original.keterangan || '-'}
          </div>
        ),
      },
      {
        id: 'aksi',
        header: 'Aksi',
        enableSorting: false,
        meta: { printHidden: true },
        cell: ({ row }) => (
          <TableRowActions
            label={`Aksi RPE ${row.original.bulan}`}
            actions={[
              {
                label: 'Lihat',
                icon: <Eye size={15} aria-hidden="true" />,
                onSelect: () => setPreviewItem(row.original),
              },
              {
                label: 'Edit',
                icon: <PencilSimple size={15} aria-hidden="true" />,
                onSelect: () => openEdit(row.original),
              },
              {
                label: 'Hapus',
                danger: true,
                disabled: delMut.isPending,
                icon:
                  delMut.isPending && delMut.variables === row.original.id ? (
                    <CircleNotch size={15} weight="bold" className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash size={15} aria-hidden="true" />
                  ),
                onSelect: async () => {
                  const yakin = await confirm({
                    title: 'Hapus data bulan?',
                    description: `Data rincian pekan efektif bulan ${row.original.bulan} akan dihapus.`,
                  });
                  if (yakin) {
                    delMut.mutate(row.original.id);
                  }
                },
              },
            ]}
          />
        ),
      },
    ],
    [delMut, jpPerPekan],
  );

  return (
    <div className="space-y-6">
      <div className="no-print">
        <h1 className="text-[13px] font-medium">Rincian Pekan Efektif (RPE)</h1>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-center">
        <div className="filter-row-scroll max-sm:mx-auto">
          <select
            aria-label="Tahun pelajaran"
            value={filterTp}
            onChange={(e) => {
              genMut.reset();
              setFilterTp(e.target.value);
            }}
            className="select-tahun-semester min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-[var(--text)]"
          >
            {withCurrentOption(tahunOptions, filterTp).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            aria-label="Semester"
            value={filterSem}
            onChange={(e) => {
              genMut.reset();
              setFilterSem(e.target.value as 'Ganjil' | 'Genap');
            }}
            className="select-tahun-semester min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-[var(--text)]"
          >
            <option value="Ganjil">Ganjil (Jul–Des)</option>
            <option value="Genap">Genap (Jan–Jun)</option>
          </select>
        </div>

        <div className="action-row-scroll max-sm:mx-auto">
          <button
            type="button"
            onClick={openConfigModal}
            className="btn-action-icon inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--primary)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>Alokasi JP</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              const yakin = await confirm({
                title: 'Hitung ulang semua bulan?',
                description: `Data ${filterTp} Semester ${filterSem} akan dihitung ulang dari Kalender Pendidikan. Perubahan manual pada angka pekan akan tertimpa.`,
              });
              if (yakin) {
                genMut.mutate({ tahunPelajaran: filterTp, semester: filterSem, timpa: true });
              }
            }}
            disabled={genMut.isPending || filteredRpe.length === 0}
            className="btn-action-icon inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] disabled:opacity-50 cursor-pointer"
          >
            {genMut.isPending ? (
              <CircleNotch size={16} weight="bold" className="animate-spin" aria-hidden="true" />
            ) : (
              <ArrowsClockwise size={16} aria-hidden="true" />
            )}
            <span>Hitung Ulang</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-action-icon inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
          >
            <Printer size={16} aria-hidden="true" />
            <span>Cetak</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span>Tambah Bulan</span>
          </button>
        </div>
      </div>

      {genMut.data ? (
        <p className="no-print text-center text-sm text-[var(--success)]">{genMut.data.message}</p>
      ) : null}

      {genMut.error ? (
        <p className="no-print text-center text-sm text-[var(--danger)]">{genMut.error.message}</p>
      ) : null}

      {filteredRpe.length >= 6 && summary.efektif < 18 ? (
        <p className="no-print rounded-xl border border-fern-300 bg-fern-50 px-3 py-2 text-xs text-fern-900">
          Pekan efektif semester ini {summary.efektif} pekan, di bawah standar minimal 18 pekan.
          Periksa kembali pekan tidak efektif atau agenda Kalender Pendidikan.
        </p>
      ) : null}

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] print:rounded-none print:border-0 print:bg-transparent print:p-0 print:shadow-none">
        <PrintKop
          profil={profil}
          title="Rincian Pekan Efektif (RPE)"
          subtitle={`Tahun Pelajaran ${filterTp} — Semester ${filterSem}`}
        />
        <div className="no-print mb-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-4">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-4">
            <div>
              <dt className="text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Madrasah
              </dt>
              <dd className="font-medium text-[var(--text)]">{profil?.namaMadrasah || '-'}</dd>
            </div>
            <div>
              <dt className="text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Guru / Mata Pelajaran
              </dt>
              <dd className="font-medium text-[var(--text)]">
                {user.nama}
                {user.mapel ? ` — ${user.mapel}` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Tahun Pelajaran
              </dt>
              <dd className="font-medium text-[var(--text)]">{filterTp}</dd>
            </div>
            <div>
              <dt className="text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Semester
              </dt>
              <dd className="font-medium text-[var(--text)]">{filterSem}</dd>
            </div>
          </dl>
        </div>
        <div className="print-only">
          <DocIdentity
            rows={[
              { label: 'Satuan Pendidikan', value: profil?.namaMadrasah || '-' },
              { label: 'Nama Guru', value: user.nama },
              { label: 'Mata Pelajaran', value: user.mapel && user.mapel !== '-' ? user.mapel : '-' },
              { label: 'Tahun Pelajaran', value: filterTp },
              { label: 'Semester', value: filterSem },
              { label: 'Beban Jam / Pekan', value: `${Math.max(1, jpPerPekan)} JP/pekan` },
            ]}
          />
        </div>

        <DataTable
          data={filteredRpe}
          columns={cols}
          hideSearch
          hideFooterInfo
          hideHeaderOnPrint
          emptyMessage={`Belum ada data untuk ${filterTp} Semester ${filterSem}. Klik "+ Tambah Bulan" untuk menambah atau mengisi 6 bulan otomatis.`}
          footerRow={
            filteredRpe.length > 0 ? (
              <tr>
                <td
                  colSpan={2}
                  className="border-t border-r border-[var(--border-subtle)] px-2 py-2 sm:px-3.5 sm:py-2.5"
                >
                  Jumlah
                </td>
                <td className="border-t border-r border-[var(--border-subtle)] px-2 py-2 sm:px-3.5 sm:py-2.5">
                  {summary.totalPekan} pekan
                </td>
                <td className="border-t border-r border-[var(--border-subtle)] px-2 py-2 sm:px-3.5 sm:py-2.5">
                  {summary.nonEfektif} pekan
                </td>
                <td className="border-t border-r border-[var(--border-subtle)] px-2 py-2 text-[var(--primary)] sm:px-3.5 sm:py-2.5">
                  {summary.efektif} pekan
                </td>
                <td className="border-t border-r border-[var(--border-subtle)] px-2 py-2 text-[var(--primary)] sm:px-3.5 sm:py-2.5">
                  {summary.totalJp} JP
                </td>
                <td className="border-t border-r border-[var(--border-subtle)] px-2 py-2 sm:px-3.5 sm:py-2.5">
                  {jpPerPekan} JP/pekan
                </td>
                <td className="no-print border-t border-[var(--border-subtle)] px-2 py-2" />
              </tr>
            ) : null
          }
        />

        <PrintSignature profil={profil} user={user} dateLabel={printDate} />
      </section>


      <ModalDialog
        open={configModalOpen}
        onClose={() => setConfigModalOpen(false)}
        title="Alokasi JP per Pekan"
      >
        {jpInfo?.sumber === 'mapel' && jpInfo.mapel ? (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
              <div>
                <dt className="text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Mata Pelajaran
                </dt>
                <dd className="font-medium text-[var(--text)]">{jpInfo.mapel.nama}</dd>
              </div>
              <div>
                <dt className="text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  JP per Pekan (JJM)
                </dt>
                <dd className="text-base font-semibold text-[var(--primary)]">{jpInfo.mapel.jjm} JP</dd>
              </div>
            </dl>
            {jpInfo.selisihJadwal ? (
              <p className="rounded-xl border border-fern-300 bg-fern-50 p-3 text-xs text-fern-900">
                JJM mapel {jpInfo.mapel.jjm} JP, tetapi jadwal mengajar menunjukkan {jpInfo.jadwal.jp} JP
                ({jpInfo.jadwal.kelas} kelas). Periksa JJM mapel atau jadwal agar dokumen konsisten.
              </p>
            ) : null}
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setConfigModalOpen(false)}
                className="min-h-[46px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        ) : jpInfo?.sumber === 'jadwal' ? (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
              <div>
                <dt className="text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  JP per Pekan
                </dt>
                <dd className="text-base font-semibold text-[var(--primary)]">{jpInfo.jadwal.jp} JP</dd>
              </div>
              <div>
                <dt className="text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Sumber
                </dt>
                <dd className="font-medium text-[var(--text)]">
                  {jpInfo.jadwal.entri} jadwal · {jpInfo.jadwal.mapel} mapel · {jpInfo.jadwal.kelas} kelas
                </dd>
              </div>
            </dl>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setConfigModalOpen(false)}
                className="min-h-[46px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              const jp = Math.max(1, Math.min(40, Number(configJp) || 1));
              saveSettingsMut.mutate(
                {
                  tahunPelajaran: filterTp,
                  semester: filterSem,
                  jpPerPekan: jp,
                },
                {
                  onSuccess: () => {
                    setJpPerPekan(jp);
                    setConfigModalOpen(false);
                  },
                },
              );
            }}
            className="space-y-4"
          >
            {saveSettingsMut.error ? (
              <p className="text-sm text-[var(--danger)]">{saveSettingsMut.error.message}</p>
            ) : null}
            <p className="rounded-xl border border-fern-300 bg-fern-50 p-3 text-xs text-fern-900">
              Guru ini belum punya jadwal mengajar. JP manual dipakai sementara. Setelah operator mengisi
              Jadwal Mengajar, JP/pekan otomatis mengikuti jadwal.
            </p>
            <label className="form-field">
              <span className="form-label">JP per Pekan *</span>
              <input
                type="number"
                min={1}
                max={40}
                required
                value={configJp}
                onChange={(e) => setConfigJp(Number(e.target.value))}
                className="form-control"
              />
            </label>
            <div className="form-actions">
              <button
                type="button"
                onClick={() => setConfigModalOpen(false)}
                className="min-h-[44px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saveSettingsMut.isPending}
                className="min-h-[44px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-60 cursor-pointer"
              >
                {saveSettingsMut.isPending ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId !== null ? 'Edit Rincian Bulan' : 'Tambah Rincian Bulan'}
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            saveMut.mutate();
          }}
          className="space-y-4"
        >
          {editingId === null ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-3">
              <div className="text-xs font-semibold text-[var(--text)]">Isi 6 Bulan Otomatis</div>
              <button
                type="button"
                onClick={() =>
                  genMut.mutate({ tahunPelajaran: form.tahunPelajaran, semester: form.semester })
                }
                disabled={genMut.isPending || saveMut.isPending}
                className="btn-action inline-flex min-h-[40px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--primary)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <Sparkle size={15} aria-hidden="true" />
                <span>{genMut.isPending ? 'Memproses...' : 'Isi 6 Bulan Otomatis'}</span>
              </button>
            </div>
          ) : null}
          {genMut.error ? (
            <p role="alert" className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
              {genMut.error.message}
            </p>
          ) : null}
          {saveMut.error ? (
            <p role="alert" className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
              {saveMut.error.message}
            </p>
          ) : null}

          <div className="form-grid-2">
            <label className="form-field">
              <span className="form-label">Tahun Pelajaran *</span>
              <select
                value={form.tahunPelajaran}
                onChange={(e) => setForm({ ...form, tahunPelajaran: e.target.value })}
                className="form-control"
              >
                {withCurrentOption(tahunOptions, form.tahunPelajaran).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              <span className="form-label">Semester *</span>
              <select
                value={form.semester}
                onChange={(e) => {
                  const sem = e.target.value as 'Ganjil' | 'Genap';
                  const allowed = monthsForSemester(sem);
                  setPlanPreview(null);
                  previewMut.reset();
                  setForm((prev) => ({
                    ...prev,
                    semester: sem,
                    bulan: allowed.includes(prev.bulan) ? prev.bulan : allowed[0],
                  }));
                }}
                className="form-control"
              >
                {SEMESTER_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <label className="form-field flex-1">
                <span className="form-label">Bulan *</span>
                <select
                  value={form.bulan}
                  onChange={(e) => {
                    setPlanPreview(null);
                    previewMut.reset();
                    setForm({ ...form, bulan: e.target.value });
                  }}
                  className="form-control"
                >
                  {monthsForSemester(form.semester).map((b) => {
                    const sudahAda = usedMonths.has(b.toLowerCase()) && b !== form.bulan;
                    return (
                      <option key={b} value={b} disabled={sudahAda}>
                        {b}
                        {sudahAda ? ' (sudah ada)' : ''}
                      </option>
                    );
                  })}
                </select>
              </label>
              <button
                type="button"
                onClick={() =>
                  previewMut.mutate({
                    tahunPelajaran: form.tahunPelajaran,
                    semester: form.semester,
                    bulan: form.bulan,
                  })
                }
                disabled={previewMut.isPending || saveMut.isPending}
                className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--primary)] hover:border-[var(--border)] hover:bg-[var(--nav-hover-bg)] disabled:opacity-60 sm:w-auto cursor-pointer"
              >
                <CalendarDots size={15} aria-hidden="true" />
                <span>{previewMut.isPending ? 'Menghitung...' : 'Hitung dari Kalender'}</span>
              </button>
            </div>
            {bulanBentrok ? (
              <p role="alert" className="text-xs text-[var(--danger)]">
                Bulan ini sudah punya data. Pilih bulan lain atau edit data yang ada.
              </p>
            ) : null}
            {previewMut.error ? (
              <p role="alert" className="text-xs text-[var(--danger)]">
                {previewMut.error.message}
              </p>
            ) : null}
            {planPreview ? (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-3 text-xs">
                <p className="font-semibold text-[var(--text)]">
                  Hasil hitung: {planPreview.jumlahPekan} pekan, {planPreview.pekanTidakEfektif} tidak
                  efektif, {planPreview.pekanEfektif} efektif.
                </p>
                {planPreview.agenda.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {planPreview.agenda.map((a) => (
                      <li key={`${a.judul}-${a.tanggalMulai}`} className="flex flex-wrap justify-between gap-x-3">
                        <span className="text-[var(--text)]">{a.judul}</span>
                        <span className="text-[var(--text-muted)]">
                          {formatRange(a.tanggalMulai, a.tanggalSelesai)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[var(--text-muted)]">
                    Tidak ada agenda kalender pada bulan ini.
                  </p>
                )}
              </div>
            ) : null}
          </div>

          <div className="form-grid-2">
            <label className="form-field">
              <span className="form-label">Jumlah Pekan *</span>
              <input
                type="number"
                min={0}
                max={6}
                required
                value={form.jumlahPekan}
                onChange={(e) => setForm({ ...form, jumlahPekan: Number(e.target.value) })}
                className="form-control"
              />
            </label>
            <label className="form-field">
              <span className="form-label">Pekan Tidak Efektif *</span>
              <input
                type="number"
                min={0}
                max={6}
                required
                value={form.pekanTidakEfektif}
                onChange={(e) => setForm({ ...form, pekanTidakEfektif: Number(e.target.value) })}
                className="form-control"
              />
            </label>
          </div>

          <label className="form-field">
            <span className="form-label">Keterangan Tidak Efektif</span>
            <input
              placeholder="Contoh: Libur Semester, SAS"
              value={form.keterangan}
              onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
              className="form-control"
            />
          </label>

          <div className="form-actions">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[44px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saveMut.isPending || bulanBentrok}
              className="min-h-[44px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-60 cursor-pointer"
            >
              {saveMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <DocPreviewModal
        open={previewItem !== null}
        onClose={() => setPreviewItem(null)}
        title={previewItem ? `Rincian Pekan Efektif — ${previewItem.bulan}` : 'Detail RPE'}
        subtitle={`${filterTp} · Semester ${filterSem} · ${Math.max(1, jpPerPekan)} JP/pekan`}
        meta={
          previewItem
            ? [
                { label: 'Bulan', value: previewItem.bulan },
                { label: 'Jumlah Pekan', value: `${previewItem.jumlahPekan} pekan` },
                { label: 'Pekan Tidak Efektif', value: `${previewItem.pekanTidakEfektif} pekan` },
                {
                  label: 'Pekan & JP Efektif',
                  value: `${previewItem.pekanEfektif} pekan (${previewItem.pekanEfektif * Math.max(1, jpPerPekan)} JP)`,
                },
              ]
            : []
        }
        sections={
          previewItem
            ? [
                {
                  fields: [
                    { label: 'Keterangan Tidak Efektif', value: previewItem.keterangan || '-' },
                  ],
                },
              ]
            : []
        }
        onEdit={previewItem ? () => openEdit(previewItem) : undefined}
        onPrint={() => window.print()}
      />
    </div>
  );
}

type DokumenDocKey =
  | 'prota'
  | 'prosem'
  | 'atp'
  | 'modul'
  | 'kktp'
  | 'kisi_soal'
  | 'daftar_nilai'
  | 'analisis_penilaian'
  | 'remedial_pengayaan'
  | 'bimbingan_rdm';

const DOKUMEN_CONFIG: Record<
  DokumenDocKey,
  {
    jenis: string;
    title: string;
    subtitle: string;
    addLabel: string;
    listTitle: string;
    ketLabel: string;
    ketPlaceholder: string;
    emptyMsg: string;
  }
> = {
  prota: {
    jenis: 'Program Tahunan',
    title: 'Program Tahunan (Prota)',
    subtitle: 'Distribusi alokasi waktu materi pokok dan elemen pembelajaran selama satu tahun pelajaran.',
    addLabel: 'Tambah Program Tahunan',
    listTitle: 'Daftar Program Tahunan',
    ketLabel: 'Materi Pokok / Alokasi JP / Catatan',
    ketPlaceholder: 'Contoh: 4 Bab (36 JP) - Lengkap dengan rincian minggu',
    emptyMsg: 'Belum ada dokumen Program Tahunan tersimpan.',
  },
  prosem: {
    jenis: 'Program Semester',
    title: 'Program Semester (Prosem)',
    subtitle: 'Penjabaran alokasi waktu dan jadwal pelaksanaan materi pembelajaran per semester.',
    addLabel: 'Tambah Program Semester',
    listTitle: 'Daftar Program Semester',
    ketLabel: 'Rincian Materi / Pekan / Alokasi JP',
    ketPlaceholder: 'Contoh: Semester Ganjil - 18 Pekan Efektif (36 JP)',
    emptyMsg: 'Belum ada dokumen Program Semester tersimpan.',
  },
  atp: {
    jenis: 'CP & Alur Tujuan Pembelajaran (ATP)',
    title: 'CP & Alur Tujuan Pembelajaran (ATP)',
    subtitle: 'Pemetaan Capaian Pembelajaran (CP) menjadi Alur Tujuan Pembelajaran (ATP) per fase.',
    addLabel: 'Tambah CP & ATP',
    listTitle: 'Daftar CP & Alur Tujuan Pembelajaran',
    ketLabel: 'Elemen / Ringkasan CP & ATP',
    ketPlaceholder: 'Contoh: Fase D - Elemen Berpikir Komputasional & TIK',
    emptyMsg: 'Belum ada dokumen CP & ATP tersimpan.',
  },
  modul: {
    jenis: 'Modul Ajar / RPP',
    title: 'Modul Ajar / RPP',
    subtitle: 'Rencana pelaksanaan pembelajaran lengkap dengan tujuan, langkah kegiatan, dan asesmen.',
    addLabel: 'Tambah Modul Ajar / RPP',
    listTitle: 'Daftar Modul Ajar / RPP',
    ketLabel: 'Topik / Pertemuan / Alokasi JP',
    ketPlaceholder: 'Contoh: Modul 01 - Algoritma Dasar (2 x 40 Menit)',
    emptyMsg: 'Belum ada dokumen Modul Ajar / RPP tersimpan.',
  },
  kktp: {
    jenis: 'Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)',
    title: 'Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)',
    subtitle: 'Indikator, rubrik, dan interval kriteria ketercapaian tujuan pembelajaran peserta didik.',
    addLabel: 'Tambah KKTP',
    listTitle: 'Daftar KKTP',
    ketLabel: 'Tujuan Pembelajaran / Interval Kriteria',
    ketPlaceholder: 'Contoh: 0-60% Belum, 61-80% Cukup, 81-100% Mahir',
    emptyMsg: 'Belum ada dokumen KKTP tersimpan.',
  },
  kisi_soal: {
    jenis: 'Kisi-Kisi & Bank Soal Asesmen',
    title: 'Kisi-Kisi & Bank Soal Asesmen',
    subtitle: 'Pemetaan indikator soal dan kumpulan instrumen asesmen formatif maupun sumatif beserta rubriknya.',
    addLabel: 'Tambah Kisi-Kisi & Bank Soal',
    listTitle: 'Daftar Kisi-Kisi & Bank Soal Asesmen',
    ketLabel: 'Lingkup Materi / Jumlah Soal / Rubrik',
    ketPlaceholder: 'Contoh: Asesmen Sumatif Bab 1-3 (30 PG + 5 Uraian)',
    emptyMsg: 'Belum ada dokumen Kisi-Kisi & Bank Soal Asesmen tersimpan.',
  },
  daftar_nilai: {
    jenis: 'Daftar Nilai (Buku Nilai)',
    title: 'Daftar Nilai (Buku Nilai)',
    subtitle: 'Rekapitulasi nilai asesmen formatif, sumatif lingkup materi, dan sumatif akhir semester.',
    addLabel: 'Tambah Daftar Nilai',
    listTitle: 'Daftar Nilai (Buku Nilai)',
    ketLabel: 'Jenis Nilai / Kelas / Keterangan',
    ketPlaceholder: 'Contoh: Rekap Formatif & Sumatif Kelas VII-A',
    emptyMsg: 'Belum ada dokumen Daftar Nilai tersimpan.',
  },
  analisis_penilaian: {
    jenis: 'Analisis Hasil Penilaian',
    title: 'Analisis Hasil Penilaian',
    subtitle: 'Pemetaan ketuntasan belajar peserta didik dan analisis butir soal untuk evaluasi pembelajaran.',
    addLabel: 'Tambah Analisis Penilaian',
    listTitle: 'Daftar Analisis Hasil Penilaian',
    ketLabel: 'Ringkasan Ketuntasan / Analisis Butir Soal',
    ketPlaceholder: 'Contoh: Tuntas 88% - Soal no. 7 & 12 perlu penguatan',
    emptyMsg: 'Belum ada dokumen Analisis Hasil Penilaian tersimpan.',
  },
  remedial_pengayaan: {
    jenis: 'Program Remedial & Pengayaan',
    title: 'Program Remedial & Pengayaan',
    subtitle: 'Catatan tindak lanjut pendampingan siswa yang belum mencapai KKTP dan pengayaan bagi yang sudah melampaui.',
    addLabel: 'Tambah Program Remedial & Pengayaan',
    listTitle: 'Daftar Program Remedial & Pengayaan',
    ketLabel: 'Sasaran Siswa / Bentuk Tindak Lanjut',
    ketPlaceholder: 'Contoh: 4 siswa remedial materi Bab 2, 6 siswa pengayaan',
    emptyMsg: 'Belum ada dokumen Program Remedial & Pengayaan tersimpan.',
  },
  bimbingan_rdm: {
    jenis: 'Catatan Bimbingan & Rapor (RDM)',
    title: 'Catatan Bimbingan & Rapor (RDM)',
    subtitle: 'Catatan perkembangan sikap/perilaku siswa dan pengisian nilai pada Rapor Digital Madrasah (RDM).',
    addLabel: 'Tambah Catatan Bimbingan & RDM',
    listTitle: 'Daftar Catatan Bimbingan & Rapor (RDM)',
    ketLabel: 'Catatan Sikap / Status Pengisian RDM',
    ketPlaceholder: 'Contoh: Nilai RDM Semester Ganjil sudah final & sinkron',
    emptyMsg: 'Belum ada dokumen Catatan Bimbingan & Rapor (RDM) tersimpan.',
  },
};

const KISI_BANK_TABS = {
  kisi: {
    label: 'Kisi-Kisi',
    jenis: 'Kisi-Kisi Soal',
    addLabel: 'Tambah Kisi-Kisi',
    searchPlaceholder: 'Cari kisi-kisi...',
    ketLabel: 'Lingkup Materi / Indikator / Jumlah Soal',
    ketPlaceholder: 'Contoh: Kisi-Kisi Sumatif Bab 1-3 (30 PG + 5 Uraian)',
    emptyMsg: 'Belum ada dokumen Kisi-Kisi Soal tersimpan.',
  },
  bank: {
    label: 'Bank Soal',
    jenis: 'Bank Soal',
    addLabel: 'Tambah Bank Soal',
    searchPlaceholder: 'Cari bank soal...',
    ketLabel: 'Topik / Bentuk Soal / Kunci & Rubrik',
    ketPlaceholder: 'Contoh: Paket Soal Bab 1-3 (30 PG + 5 Uraian + Kunci)',
    emptyMsg: 'Belum ada dokumen Bank Soal tersimpan.',
  },
} as const;

function KelasInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const inputId = useId();
  const listId = useId();
  const kelasOptions = useKelasOptions();
  const kelasFaseOptions = useMemo(() => [...kelasOptions, 'Fase D'], [kelasOptions]);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });

  const filteredOptions = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return kelasFaseOptions;
    return kelasFaseOptions.filter((opt) => opt.toLowerCase().includes(q));
  }, [kelasFaseOptions, value]);

  const updatePosition = () => {
    const input = inputRef.current;
    if (!input) return;
    const rect = input.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 180), window.innerWidth - 24);
    const estimated = Math.min(filteredOptions.length * 38 + 12, 272);
    const openUp = window.innerHeight - rect.bottom < estimated + 12 && rect.top > estimated + 12;
    setCoords({
      top: openUp ? Math.max(12, rect.top - estimated - 6) : rect.bottom + 6,
      left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
      width,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (wrapperRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        inputRef.current?.focus();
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
  }, [open, filteredOptions.length]);

  return (
    <div className="form-field">
      <label htmlFor={inputId} className="form-label">
        Kelas / Fase *
      </label>
      <div ref={wrapperRef} className="relative w-full">
        <input
          ref={inputRef}
          id={inputId}
          required
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-autocomplete="list"
          placeholder="Contoh: VII-A / Fase D"
          value={value}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={(event) => {
            const next = event.relatedTarget as Node | null;
            if (next && panelRef.current?.contains(next)) return;
            setOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setOpen(true);
            }
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          className="form-control pr-10"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Tampilkan pilihan kelas"
          aria-haspopup="listbox"
          aria-expanded={open}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => setOpen((prev) => !prev)}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <CaretDown
            size={15}
            weight="bold"
            aria-hidden="true"
            className={`transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {open ? (
          <div
            ref={panelRef}
            id={listId}
            role="listbox"
            aria-label="Pilihan kelas atau fase"
            style={{ top: coords.top, left: coords.left, width: coords.width }}
            className="fixed z-50 max-h-[272px] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-1.5 text-[var(--text)] shadow-[0_12px_32px_rgba(18,36,10,0.18),0_2px_8px_rgba(18,36,10,0.06)]"
          >
            {filteredOptions.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-[var(--text-muted)]">
                Tidak ada pilihan. Ketik manual atau pilih dari daftar.
              </p>
            ) : (
              filteredOptions.map((opt) => {
                const selected = opt === value;
                return (
                  <button
                    key={opt}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      onChange(opt);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm cursor-pointer ${
                      selected
                        ? 'bg-[var(--nav-active-bg)] font-semibold text-[var(--nav-active-text)]'
                        : 'hover:bg-[var(--nav-hover-bg)]'
                    }`}
                  >
                    <span>{opt}</span>
                    {selected ? <Check size={14} weight="bold" aria-hidden="true" /> : null}
                  </button>
                );
              })
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function DokumenModuleView({
  mode,
  docKey,
  user,
}: {
  mode: 'perencanaan' | 'penilaian';
  docKey?: DokumenDocKey;
  user: UserSession;
}) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const isPerencanaan = mode === 'perencanaan';
  const isKisiBank = docKey === 'kisi_soal';
  const cfg = docKey ? DOKUMEN_CONFIG[docKey] : null;
  const fixedJenis = cfg?.jenis;
  const jenisOptions = isPerencanaan ? PERENCANAAN_JENIS_OPTIONS : PENILAIAN_JENIS_OPTIONS;
  const {
    profil,
    isLoaded,
    tahun: filterTahun,
    setTahun: setFilterTahun,
    semester: filterSemester,
    setSemester: setFilterSemester,
    tahunOptions,
  } = usePeriodeFilter();
  const selectedDokumenSemester =
    filterSemester === 'Genap'
      ? (DOKUMEN_SEMESTER_OPTIONS[1] ?? 'Semester Genap')
      : (DOKUMEN_SEMESTER_OPTIONS[0] ?? 'Semester Ganjil');

  const query = useQuery({
    queryKey: [mode, filterTahun, filterSemester],
    queryFn: () =>
      isPerencanaan
        ? api.listPerencanaan({ tahunPelajaran: filterTahun, semester: filterSemester })
        : api.listPenilaian({ tahunPelajaran: filterTahun, semester: filterSemester }),
    enabled: isLoaded,
  });

  const [kisiTab, setKisiTab] = useQueryTab('kisi_tab', 'kisi', KISI_TAB_VALUES);
  const [tabSearch, setTabSearch] = useState('');
  const [listSearch, setListSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [previewItem, setPreviewItem] = useState<DokumenModuleItem | null>(null);
  const activeKisiCfg = kisiTab === 'kisi' ? KISI_BANK_TABS.kisi : KISI_BANK_TABS.bank;
  const [form, setForm] = useState({
    jenis: (isKisiBank ? activeKisiCfg.jenis : fixedJenis) || (jenisOptions[0] as string),
    kelas: '',
    semester: selectedDokumenSemester as string,
    tahun: filterTahun as string,
    tautan: '',
    keterangan: '',
  });

  const openAdd = () => {
    setEditingId(null);
    setForm({
      jenis: (isKisiBank ? activeKisiCfg.jenis : fixedJenis) || (jenisOptions[0] as string),
      kelas: '',
      semester: selectedDokumenSemester,
      tahun: filterTahun,
      tautan: '',
      keterangan: '',
    });
    setModalOpen(true);
  };

  const openEdit = (r: DokumenModuleItem) => {
    setEditingId(r.id);
    setForm({
      jenis: isKisiBank ? activeKisiCfg.jenis : r.jenis,
      kelas: r.kelas,
      semester: r.semester || DOKUMEN_SEMESTER_OPTIONS[0],
      tahun: r.tahun || TAHUN_PELAJARAN_OPTIONS[1],
      tautan: r.tautan || '',
      keterangan: r.keterangan || '',
    });
    setModalOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        ...form,
        jenis: isKisiBank ? activeKisiCfg.jenis : fixedJenis || form.jenis,
      };
      if (editingId !== null) {
        return isPerencanaan
          ? api.updatePerencanaan(editingId, payload)
          : api.updatePenilaian(editingId, payload);
      }
      return isPerencanaan ? api.createPerencanaan(payload) : api.createPenilaian(payload);
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditingId(null);
      void qc.invalidateQueries({ queryKey: [mode] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const delMut = useMutation({
    mutationFn: (id: number) => (isPerencanaan ? api.deletePerencanaan(id) : api.deletePenilaian(id)),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [mode] }),
  });

  const [printTarget, setPrintTarget] = useState<
    { kind: 'list' } | { kind: 'item'; item: DokumenModuleItem } | null
  >(null);

  useEffect(() => {
    if (!printTarget) return;
    const timer = window.setTimeout(() => {
      window.print();
      setPrintTarget(null);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [printTarget]);

  const kisiItems = useMemo(() => {
    const raw = query.data?.items ?? [];
    return raw.filter(
      (item) =>
        item.jenis === KISI_BANK_TABS.kisi.jenis ||
        item.jenis === DOKUMEN_CONFIG.kisi_soal.jenis,
    );
  }, [query.data?.items]);

  const bankItems = useMemo(() => {
    const raw = query.data?.items ?? [];
    return raw.filter((item) => item.jenis === KISI_BANK_TABS.bank.jenis);
  }, [query.data?.items]);

  const items = useMemo(() => {
    if (isKisiBank) {
      return kisiTab === 'kisi' ? kisiItems : bankItems;
    }
    const raw = query.data?.items ?? [];
    if (!fixedJenis) return raw;
    return raw.filter((item) => item.jenis === fixedJenis);
  }, [isKisiBank, kisiTab, kisiItems, bankItems, query.data?.items, fixedJenis]);

  const cols = useMemo<ColumnDef<DokumenModuleItem, unknown>[]>(
    () => [
      ...(!fixedJenis ? [{ accessorKey: 'jenis', header: 'Jenis Dokumen' } as ColumnDef<DokumenModuleItem, unknown>] : []),
      { accessorKey: 'kelas', header: 'Kelas / Fase' },
      { accessorKey: 'semester', header: 'Semester' },
      { accessorKey: 'tahun', header: 'Tahun Pelajaran' },
      {
        accessorKey: 'tautan',
        header: 'Tautan',
        cell: ({ row }) => {
          const href = safeHttpUrl(row.original.tautan);
          return href ? (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline"
            >
              <LinkIcon size={14} aria-hidden="true" />
              <span>Buka Dokumen</span>
            </a>
          ) : (
            '-'
          );
        },
      },
      {
        accessorKey: 'keterangan',
        header: 'Keterangan',
        cell: ({ row }) => {
          const plain = extractPlainText(row.original.keterangan || '');
          return (
            <div className="max-w-xs line-clamp-2 text-xs" title={plain || undefined}>
              <RichDocContent value={row.original.keterangan} className="doc-rich-table" fallback="-" />
            </div>
          );
        },
      },
      {
        id: 'aksi',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <TableRowActions
            label={`Aksi dokumen ${row.original.jenis} ${row.original.kelas}`}
            actions={[
              {
                label: 'Lihat',
                icon: <Eye size={15} aria-hidden="true" />,
                onSelect: () => setPreviewItem(row.original),
              },
              {
                label: 'Edit',
                icon: <PencilSimple size={15} aria-hidden="true" />,
                onSelect: () => openEdit(row.original),
              },
              {
                label: 'Cetak',
                icon: <Printer size={15} aria-hidden="true" />,
                onSelect: () => setPrintTarget({ kind: 'item', item: row.original }),
              },
              {
                label: 'Hapus',
                danger: true,
                disabled: delMut.isPending,
                icon:
                  delMut.isPending && delMut.variables === row.original.id ? (
                    <CircleNotch size={15} weight="bold" className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash size={15} aria-hidden="true" />
                  ),
                onSelect: async () => {
                  const yakin = await confirm({
                    title: 'Hapus dokumen?',
                    description: `Dokumen "${row.original.jenis} (${row.original.kelas})" akan dihapus.`,
                  });
                  if (yakin) {
                    delMut.mutate(row.original.id);
                  }
                },
              },
            ]}
          />
        ),
      },
    ],
    [delMut, fixedJenis],
  );

  const pageTitle = cfg ? cfg.title : 'Perangkat Penilaian & Asesmen';
  const activeTitle = isKisiBank ? activeKisiCfg.jenis : cfg ? cfg.jenis : 'Dokumen Penilaian';
  const activeSearchPlaceholder = isKisiBank
    ? activeKisiCfg.searchPlaceholder
    : 'Cari kelas, semester, atau keterangan...';
  const activeEmptyMsg = isKisiBank
    ? activeKisiCfg.emptyMsg
    : cfg
      ? cfg.emptyMsg
      : 'Belum ada dokumen penilaian tersimpan.';
  const searchValue = isKisiBank ? tabSearch : listSearch;
  const setSearchValue = isKisiBank ? setTabSearch : setListSearch;

  return (
    <div className="space-y-5">
      <div className="no-print">
        <h1 className="text-[13px] font-medium">{pageTitle}</h1>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-center">
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto max-sm:justify-center">
          <div className="filter-row-scroll max-sm:mx-auto">
            <PeriodeFilterSelects
              tahun={filterTahun}
              onTahunChange={setFilterTahun}
              tahunOptions={tahunOptions}
              semester={filterSemester}
              onSemesterChange={setFilterSemester}
            />
          </div>
          {isKisiBank ? (
            <div
              role="group"
              aria-label="Tampilan Kisi-Kisi dan Bank Soal"
              className="grid w-full grid-cols-2 items-stretch gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-1 sm:inline-flex sm:w-auto"
            >
              <button
                type="button"
                id="tab-kisi-soal"
                aria-pressed={kisiTab === 'kisi'}
                aria-controls="panel-kisi-bank"
                onClick={() => {
                  setKisiTab('kisi');
                  setTabSearch('');
                }}
                className={`inline-flex min-h-[40px] items-center justify-center rounded-lg px-3 text-xs transition-colors cursor-pointer text-center sm:px-4 sm:text-sm ${
                  kisiTab === 'kisi'
                    ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] font-semibold'
                    : 'text-[var(--text-muted)] font-medium hover:bg-[var(--nav-hover-bg)]'
                }`}
              >
                Kisi-Kisi ({kisiItems.length})
              </button>
              <button
                type="button"
                id="tab-bank-soal"
                aria-pressed={kisiTab === 'bank'}
                aria-controls="panel-kisi-bank"
                onClick={() => {
                  setKisiTab('bank');
                  setTabSearch('');
                }}
                className={`inline-flex min-h-[40px] items-center justify-center rounded-lg px-3 text-xs transition-colors cursor-pointer text-center sm:px-4 sm:text-sm ${
                  kisiTab === 'bank'
                    ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] font-semibold'
                    : 'text-[var(--text-muted)] font-medium hover:bg-[var(--nav-hover-bg)]'
                }`}
              >
                Bank Soal ({bankItems.length})
              </button>
            </div>
          ) : null}

          <div className="relative w-full sm:w-64">
            <MagnifyingGlass
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder={activeSearchPlaceholder}
              aria-label={activeSearchPlaceholder}
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] pl-9 pr-3 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
            />
          </div>
        </div>

        <div className="action-row-scroll max-sm:mx-auto">
          <button
            type="button"
            onClick={() => setPrintTarget({ kind: 'list' })}
            disabled={items.length === 0}
            className="btn-action-icon inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] disabled:opacity-50 cursor-pointer"
          >
            <Printer size={16} aria-hidden="true" />
            <span>Cetak</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
          >
            <Plus size={16} weight="bold" />
            <span>
              {isKisiBank ? activeKisiCfg.addLabel : cfg ? cfg.addLabel : 'Tambah Penilaian'}
            </span>
          </button>
        </div>
      </div>

      {printTarget?.kind === 'item' ? (
        <PenilaianDocument item={printTarget.item} profil={profil} user={user} title={activeTitle} />
      ) : (
        <PenilaianListDocument
          items={items}
          profil={profil}
          user={user}
          title={activeTitle}
          subtitle={isKisiBank ? `Daftar ${activeKisiCfg.jenis}` : pageTitle}
          periodeLabel={`${filterTahun} — Semester ${filterSemester}`}
        />
      )}

      <section className="no-print rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]">
        <DataTable
          title={isKisiBank ? `Daftar ${activeKisiCfg.jenis}` : cfg ? cfg.listTitle : 'Daftar Penilaian & Asesmen'}
          data={items}
          columns={cols}
          searchPlaceholder={activeSearchPlaceholder}
          emptyMessage={activeEmptyMsg}
          searchValue={searchValue}
          onSearchChange={setSearchValue}
          hideToolbar
        />
      </section>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingId !== null
            ? `Edit ${isKisiBank ? activeKisiCfg.jenis : cfg ? cfg.jenis : 'Dokumen'}`
            : isKisiBank
              ? activeKisiCfg.addLabel
              : cfg
                ? cfg.addLabel
                : 'Tambah Dokumen'
        }
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            saveMut.mutate();
          }}
          className="space-y-4"
        >
          {saveMut.error ? (
            <p role="alert" className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
              {saveMut.error.message}
            </p>
          ) : null}
          {!fixedJenis ? (
            <label className="form-field">
              <span className="form-label">Jenis Dokumen *</span>
              <select
                value={form.jenis}
                onChange={(e) => setForm({ ...form, jenis: e.target.value })}
                className="form-control"
              >
                {jenisOptions.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <KelasInput
            value={form.kelas}
            onChange={(kelas) => setForm({ ...form, kelas })}
          />

          <div className="form-grid-2">
            <label className="form-field">
              <span className="form-label">Semester *</span>
              <select
                value={form.semester}
                onChange={(e) => setForm({ ...form, semester: e.target.value })}
                className="form-control"
              >
                {DOKUMEN_SEMESTER_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              <span className="form-label">Tahun Pelajaran *</span>
              <select
                value={form.tahun}
                onChange={(e) => setForm({ ...form, tahun: e.target.value })}
                className="form-control"
              >
                {withCurrentOption(tahunOptions, form.tahun).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="form-field">
            <label htmlFor="dokumen-tautan" className="form-label">
              Tautan / File Dokumen
            </label>
            <FileUploadField
              id="dokumen-tautan"
              kind="dokumen"
              value={form.tautan}
              onChange={(url) => setForm({ ...form, tautan: url })}
              placeholder="https://drive.google.com/... atau unggah PDF/Word"
            />
          </div>

          <RichTextField
            label={isKisiBank ? activeKisiCfg.ketLabel : cfg ? cfg.ketLabel : 'Keterangan'}
            rows={3}
            placeholder={isKisiBank ? activeKisiCfg.ketPlaceholder : cfg ? cfg.ketPlaceholder : 'Ringkasan materi / catatan'}
            value={form.keterangan}
            onChange={(val) => setForm({ ...form, keterangan: val })}
          />

          <div className="form-actions">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[44px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saveMut.isPending}
              className="min-h-[44px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              {saveMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <DocPreviewModal
        open={previewItem !== null}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.jenis || activeTitle}
        subtitle={
          previewItem
            ? `Kelas ${previewItem.kelas || '-'} · ${previewItem.semester || '-'} · ${previewItem.tahun || '-'}`
            : undefined
        }
        meta={
          previewItem
            ? [
                { label: 'Jenis Dokumen', value: previewItem.jenis || '-' },
                { label: 'Kelas / Fase', value: previewItem.kelas || '-' },
                { label: 'Semester', value: previewItem.semester || '-' },
                { label: 'Tahun Pelajaran', value: previewItem.tahun || '-' },
              ]
            : []
        }
        sections={
          previewItem
            ? [
                {
                  fields: [
                    ...(safeHttpUrl(previewItem.tautan)
                      ? [
                          {
                            label: 'Tautan / File Dokumen',
                            value: previewItem.tautan,
                            href: safeHttpUrl(previewItem.tautan) ?? undefined,
                          },
                        ]
                      : []),
                    {
                      label: isKisiBank ? activeKisiCfg.ketLabel : cfg ? cfg.ketLabel : 'Keterangan',
                      value: previewItem.keterangan || '-',
                      rich: true,
                    },
                  ],
                },
              ]
            : []
        }
        onEdit={previewItem ? () => openEdit(previewItem) : undefined}
        onPrint={
          previewItem ? () => setPrintTarget({ kind: 'item', item: previewItem }) : undefined
        }
      />
    </div>
  );
}

