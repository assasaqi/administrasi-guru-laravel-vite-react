import {
  JAM_KE_OPTIONS,
  JENIS_BAHAN_OPTIONS,
  JENIS_LKPD_OPTIONS,
  KELAS_OPTIONS,
  safeHttpUrl,
  type BahanAjarItem,
  type KalenderItem,
  type LkpdItem,
  type PresensiSummaryItem,
  type UserSession,
} from '@madrasah/shared';
import { CircleNotch, Eye, Link as LinkIcon, MagnifyingGlass, PencilSimple, Plus, Printer, Trash, UserPlus } from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { useJadwalGuru, useKelasOptions, usePeriodeFilter, withCurrentOption } from '../lib/useLembagaData';
import { useQueryTab } from '../lib/useQueryTab';
import { useConfirm } from './ConfirmDialog';
import { DataTable } from './DataTable';
import { DatePickerInput } from './DatePickerInput';
import { DocPreviewModal } from './DocPreviewModal';
import { DocFormatToolbar, DocRichField, useRichMultiForm } from './DocRichEditor';
import { FileUploadField } from './FileUploadField';
import { ModalDialog } from './ModalDialog';
import { PeriodeFilterSelects, PrintKop, PrintSignature } from './PerangkatShared';
import { BahanAjarDocument, BahanAjarListDocument, DocIdentity, LkpdDocument, LkpdListDocument } from './PelaksanaanShared';
import { TableRowActions } from './TableRowActions';

function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

/** Format tanggal ISO (YYYY-MM-DD) menjadi "13 Desember 2026". */
function formatTanggalIndo(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso || '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

const STATUS_LABEL = {
  H: 'Hadir',
  S: 'Sakit',
  I: 'Izin',
  A: 'Alpa',
} as const;

const STATUS_ACTIVE_CLASS = {
  H: 'bg-[var(--success-bg)] text-[var(--success)] ring-1 ring-[var(--success)]/30 shadow-xs',
  S: 'bg-fern-200 text-fern-900 ring-1 ring-fern-300 shadow-xs',
  I: 'bg-[var(--nav-active-bg)] text-[var(--primary)] ring-1 ring-[var(--primary)]/30 shadow-xs',
  A: 'bg-[var(--danger-bg)] text-[var(--danger)] ring-1 ring-[var(--danger)]/30 shadow-xs',
} as const;

const PRESENSI_TAB_VALUES = ['input', 'riwayat'] as const;
const PENGATURAN_TAB_VALUES = ['profil', 'keamanan'] as const;

/** Agenda kalender yang menandai hari libur / tanggal merah (termasuk libur semester). */
function isHolidayKalenderItem(item: KalenderItem): boolean {
  const kategori = (item.kategori || '').toLowerCase();
  const judul = (item.judul || '').toLowerCase();
  return (
    kategori.includes('libur') ||
    kategori.includes('cuti') ||
    judul.includes('libur') ||
    judul.includes('tanggal merah')
  );
}

export function PresensiSiswaView({ user }: { user: UserSession }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const masterKelasOptions = useKelasOptions();
  const { profil, isLoaded, tahun, setTahun, semester, setSemester, tahunOptions } = usePeriodeFilter();
  const { allKelasOptions } = useJadwalGuru(user, {
    tahunPelajaran: tahun,
    semester,
    enabled: isLoaded,
  });
  const kelasOptions = allKelasOptions.length > 0 ? allKelasOptions : masterKelasOptions;
  const [activeTab, setActiveTab] = useQueryTab('presensi_tab', 'input', PRESENSI_TAB_VALUES);
  const [historySearch, setHistorySearch] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [previewPresensi, setPreviewPresensi] = useState<
    Awaited<ReturnType<typeof api.getPresensiDetail>> | null
  >(null);
  const [printPresensi, setPrintPresensi] = useState<
    Awaited<ReturnType<typeof api.getPresensiDetail>> | null
  >(null);
  const [tanggal, setTanggal] = useState(todayIso());
  const [kelas, setKelas] = useState<string>(kelasOptions[0] ?? KELAS_OPTIONS[0]);
  const [jamKe, setJamKe] = useState<string>(JAM_KE_OPTIONS[0]);

  useEffect(() => {
    if (editingId === null && kelasOptions.length > 0 && !kelasOptions.includes(kelas)) {
      setKelas(kelasOptions[0]);
    }
  }, [editingId, kelasOptions, kelas]);
  const [statuses, setStatuses] = useState<Record<number, { status: 'H' | 'S' | 'I' | 'A'; catatan: string }>>({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [siswaModalOpen, setSiswaModalOpen] = useState(false);
  const [siswaForm, setSiswaForm] = useState({
    kelas: KELAS_OPTIONS[0] as string,
    nis: '',
    nama: '',
    jk: 'L' as 'L' | 'P',
  });

  const siswaQuery = useQuery({
    queryKey: ['siswa', kelas, tahun],
    queryFn: () => api.listSiswaByKelas(kelas, tahun),
    enabled: isLoaded && Boolean(kelas),
  });
  const historyQuery = useQuery({
    queryKey: ['presensi', tahun, semester],
    queryFn: () => api.listPresensi({ tahunPelajaran: tahun, semester }),
    enabled: isLoaded,
  });
  const kalenderQuery = useQuery({
    queryKey: ['kalender'],
    queryFn: () => api.listKalender(),
    enabled: isLoaded,
    staleTime: 5 * 60 * 1000,
  });

  const students = siswaQuery.data?.items ?? [];

  const holidayInfo = useMemo(() => {
    if (!tanggal) return { isHoliday: false, label: '' };
    const items = kalenderQuery.data?.items ?? [];
    const event = items.find((item) => {
      const mulai = item.tanggalMulai;
      const selesai = item.tanggalSelesai || mulai;
      return Boolean(mulai) && tanggal >= mulai && tanggal <= selesai && isHolidayKalenderItem(item);
    });
    if (event) return { isHoliday: true, label: event.judul || 'Hari Libur' };
    const day = new Date(`${tanggal}T00:00:00`).getDay();
    if (day === 0) return { isHoliday: true, label: 'Hari Minggu' };
    return { isHoliday: false, label: '' };
  }, [tanggal, kalenderQuery.data]);
  const isHolidayDate = holidayInfo.isHoliday;
  const isCalendarLoading = kalenderQuery.isLoading;

  const presensiStats = useMemo(() => {
    if (isHolidayDate) return { total: 0, hadir: 0, sakit: 0, izin: 0, alpa: 0 };
    let hadir = 0;
    let sakit = 0;
    let izin = 0;
    let alpa = 0;
    for (const s of students) {
      const code = statuses[s.id]?.status ?? 'H';
      if (code === 'H') hadir++;
      else if (code === 'S') sakit++;
      else if (code === 'I') izin++;
      else if (code === 'A') alpa++;
    }
    return { total: students.length, hadir, sakit, izin, alpa };
  }, [students, statuses, isHolidayDate]);

  useEffect(() => {
    if (editingId !== null) return;
    const next: Record<number, { status: 'H' | 'S' | 'I' | 'A'; catatan: string }> = {};
    for (const s of students) {
      next[s.id] = statuses[s.id] ?? { status: 'H', catatan: '' };
    }
    setStatuses(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kelas, students.length, editingId]);

  const resetEditMode = () => {
    setEditingId(null);
    setTanggal(todayIso());
    setJamKe(JAM_KE_OPTIONS[0]);
    const resetMap: Record<number, { status: 'H' | 'S' | 'I' | 'A'; catatan: string }> = {};
    for (const s of students) resetMap[s.id] = { status: 'H', catatan: '' };
    setStatuses(resetMap);
  };

  const openEdit = async (id: number) => {
    setFeedback(null);
    try {
      const detail = await api.getPresensiDetail(id);
      setEditingId(detail.id);
      setTanggal(detail.tanggal);
      setKelas(detail.kelas);
      setJamKe(detail.jamKe);
      const next: Record<number, { status: 'H' | 'S' | 'I' | 'A'; catatan: string }> = {};
      for (const s of detail.students) {
        next[s.id] = { status: s.status, catatan: s.catatan };
      }
      setStatuses(next);
      setActiveTab('input');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat detail presensi.',
      });
    }
  };

  const openPreview = async (id: number) => {
    setFeedback(null);
    try {
      const detail = await api.getPresensiDetail(id);
      setPreviewPresensi(detail);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat detail presensi.',
      });
    }
  };

  useEffect(() => {
    if (!printPresensi) return;
    const timer = window.setTimeout(() => {
      window.print();
      setPrintPresensi(null);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [printPresensi]);

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        tanggal,
        kelas,
        jamKe,
        entries: students.map((s) => ({
          nis: s.nis,
          nama: s.nama,
          status: statuses[s.id]?.status ?? 'H',
          catatan: statuses[s.id]?.catatan ?? '',
        })),
      };
      return editingId !== null ? api.updatePresensi(editingId, payload) : api.createPresensi(payload);
    },
    onSuccess: (res) => {
      setFeedback({ type: 'ok', text: res.message });
      resetEditMode();
      void qc.invalidateQueries({ queryKey: ['presensi'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan presensi.',
      });
    },
  });

  const saveSiswaMut = useMutation({
    mutationFn: () => api.createSiswaGuru(siswaForm),
    onSuccess: (res) => {
      setFeedback({ type: 'ok', text: res.message });
      setSiswaForm({ kelas, nis: '', nama: '', jk: 'L' });
      setSiswaModalOpen(false);
      void qc.invalidateQueries({ queryKey: ['siswa'] });
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
  });

  const openAddSiswa = () => {
    saveSiswaMut.reset();
    setSiswaForm({ kelas, nis: '', nama: '', jk: 'L' });
    setSiswaModalOpen(true);
  };
  const canAddSiswa =
    user.role === 'admin' ||
    (user.kelasBinaan ?? []).some((k) => k.trim().toLowerCase() === kelas.trim().toLowerCase());

  const delMut = useMutation({
    mutationFn: (id: number) => api.deletePresensi(id),
    onSuccess: (_res, id) => {
      if (editingId === id) resetEditMode();
      void qc.invalidateQueries({ queryKey: ['presensi'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const cols = useMemo<ColumnDef<PresensiSummaryItem, unknown>[]>(
    () => [
      { accessorKey: 'tanggal', header: 'Tanggal' },
      { accessorKey: 'kelas', header: 'Kelas' },
      {
        accessorKey: 'jamKe',
        header: 'Jam',
        cell: ({ row }) => (
          <span className="inline-block min-w-[8rem] whitespace-nowrap">{row.original.jamKe}</span>
        ),
      },
      {
        id: 'hadir',
        header: 'Hadir',
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.hadir}/{row.original.total}
          </span>
        ),
      },
      {
        id: 'sia',
        header: 'S / I / A',
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            S:{row.original.sakit} I:{row.original.izin} A:{row.original.alpa}
          </span>
        ),
      },
      { accessorKey: 'keterangan', header: 'Keterangan' },
      {
        id: 'aksi',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <TableRowActions
            label={`Aksi presensi ${row.original.tanggal} ${row.original.kelas}`}
            actions={[
              {
                label: 'Lihat',
                icon: <Eye size={15} aria-hidden="true" />,
                onSelect: () => void openPreview(row.original.id),
              },
              {
                label: 'Edit',
                icon: <PencilSimple size={15} aria-hidden="true" />,
                onSelect: () => void openEdit(row.original.id),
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
                    title: 'Hapus presensi?',
                    description: `Presensi tanggal ${row.original.tanggal} (${row.original.kelas}) akan dihapus.`,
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [delMut],
  );

  const setKehadiran = (id: number, status: 'H' | 'S' | 'I' | 'A') =>
    setStatuses((prev) => ({ ...prev, [id]: { status, catatan: prev[id]?.catatan ?? '' } }));

  const setCatatan = (id: number, catatan: string, status: 'H' | 'S' | 'I' | 'A') =>
    setStatuses((prev) => ({ ...prev, [id]: { status, catatan } }));

  return (
    <div className="space-y-5">
      <div className="no-print">
        <h1 className="text-[13px] font-medium">Daftar Hadir (Presensi) Siswa</h1>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-center">
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:justify-center">
          <div className="filter-row-scroll max-sm:mx-auto">
            <PeriodeFilterSelects
              tahun={tahun}
              onTahunChange={setTahun}
              tahunOptions={tahunOptions}
              semester={semester}
              onSemesterChange={setSemester}
            />
          </div>
          <div
            role="group"
            aria-label="Tampilan Daftar Hadir"
            className="grid w-full grid-cols-2 items-stretch gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-1 sm:inline-flex sm:w-auto sm:flex-wrap sm:items-center"
          >
          <button
            type="button"
            id="tab-presensi-input"
            aria-pressed={activeTab === 'input'}
            aria-controls="panel-presensi-input"
            onClick={() => setActiveTab('input')}
            className={`inline-flex min-h-[40px] items-center justify-center rounded-lg px-3 text-xs leading-tight transition-colors cursor-pointer text-center sm:px-4 sm:text-sm ${
              activeTab === 'input'
                ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] font-semibold'
                : 'text-[var(--text-muted)] font-medium hover:bg-[var(--nav-hover-bg)]'
            }`}
          >
            {editingId !== null ? `Edit Presensi Kelas (${kelas})` : 'Input Presensi Per Siswa'}
          </button>
          <button
            type="button"
            id="tab-presensi-riwayat"
            aria-pressed={activeTab === 'riwayat'}
            aria-controls="panel-presensi-riwayat"
            onClick={() => setActiveTab('riwayat')}
            className={`inline-flex min-h-[40px] items-center justify-center rounded-lg px-3 text-xs leading-tight transition-colors cursor-pointer text-center sm:px-4 sm:text-sm ${
              activeTab === 'riwayat'
                ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] font-semibold'
                : 'text-[var(--text-muted)] font-medium hover:bg-[var(--nav-hover-bg)]'
            }`}
          >
            Riwayat Rekap Presensi Kelas ({historyQuery.data?.items.length ?? 0})
          </button>
          </div>
          {activeTab === 'riwayat' ? (
            <search className="relative w-full sm:w-64">
              <MagnifyingGlass
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                type="search"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Cari presensi..."
                aria-label="Cari presensi..."
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] pl-9 pr-3 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
              />
            </search>
          ) : null}
        </div>
        <div className="action-row-scroll max-sm:mx-auto">
          {activeTab === 'input' ? (
            <button
              type="button"
              disabled={students.length === 0 || isHolidayDate || isCalendarLoading}
              onClick={() => {
                const allH: Record<number, { status: 'H' | 'S' | 'I' | 'A'; catatan: string }> = {};
                for (const s of students) allH[s.id] = { status: 'H', catatan: '' };
                setStatuses(allH);
              }}
              className="btn-action inline-flex min-h-[46px] items-center justify-center rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] disabled:opacity-50 cursor-pointer"
            >
              Tandai Hadir Semua
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => window.print()}
            disabled={students.length === 0 || isHolidayDate || isCalendarLoading}
            className="btn-action-icon inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] disabled:opacity-50 cursor-pointer"
          >
            <Printer size={16} aria-hidden="true" />
            <span>Cetak</span>
          </button>
          {canAddSiswa ? (
            <button
              type="button"
              onClick={openAddSiswa}
              className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <UserPlus size={16} aria-hidden="true" />
              <span>Tambah Siswa</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="print-only text-[var(--text)]">
        {(() => {
          const printKelas = printPresensi?.kelas ?? kelas;
          const printTanggal = printPresensi?.tanggal ?? tanggal;
          const printJamKe = printPresensi?.jamKe ?? jamKe;
          const printRows = printPresensi
            ? printPresensi.students.map((s) => ({
                id: s.id,
                nis: s.nis,
                nama: s.nama,
                jk: (s as { jk?: string }).jk ?? '-',
                status: s.status,
                catatan: s.catatan,
              }))
            : isHolidayDate || isCalendarLoading
              ? []
              : students.map((s) => ({
                  id: s.id,
                  nis: s.nis,
                  nama: s.nama,
                  jk: s.jk,
                  status: statuses[s.id]?.status ?? 'H',
                  catatan: statuses[s.id]?.catatan ?? '',
                }));
          const printStats = {
            total: printRows.length,
            hadir: printRows.filter((r) => r.status === 'H').length,
            sakit: printRows.filter((r) => r.status === 'S').length,
            izin: printRows.filter((r) => r.status === 'I').length,
            alpa: printRows.filter((r) => r.status === 'A').length,
          };
          return (
            <>
              <PrintKop
                profil={profil}
                title="Daftar Hadir Siswa"
                subtitle={`Kelas ${printKelas} — ${formatTanggalIndo(printTanggal)}`}
              />
              <DocIdentity
                rows={[
                  { label: 'Mata Pelajaran', value: user.mapel && user.mapel !== '-' ? user.mapel : '-' },
                  { label: 'Kelas / Rombel', value: printKelas },
                  { label: 'Hari / Tanggal', value: formatTanggalIndo(printTanggal) },
                  { label: 'Jam Pelajaran', value: printJamKe },
                  { label: 'Nama Guru', value: user.nama },
                ]}
              />
              <table className="mt-4 w-full border-collapse text-[10px]">
                <colgroup className="print-colgroup">
                  {['4%', '9%', '30%', '5%', '5%', '5%', '5%', '5%', '32%'].map((width, index) => (
                    <col key={index} style={{ width }} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {['No', 'NIS', 'Nama Siswa', 'L/P', 'H', 'S', 'I', 'A', 'Keterangan'].map((head) => (
                      <th key={head} className="font-normal text-[13px]">
                        {head}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {printRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="border border-black px-2 py-3 text-center">
                        {isHolidayDate
                          ? 'Tidak ada daftar hadir siswa pada hari libur / tanggal merah.'
                          : 'Belum ada data siswa.'}
                      </td>
                    </tr>
                  ) : (
                    printRows.map((s, idx) => (
                      <tr key={s.id}>
                        <td className="border border-black px-1.5 py-1 text-center">{idx + 1}</td>
                        <td className="border border-black px-1.5 py-1">{s.nis}</td>
                        <td className="border border-black px-1.5 py-1">{s.nama}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{s.jk}</td>
                        {(['H', 'S', 'I', 'A'] as const).map((code) => (
                          <td key={code} className="font-normal text-[13px]">
                            {s.status === code ? '✓' : ''}
                          </td>
                        ))}
                        <td className="border border-black px-1.5 py-1">{s.catatan}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4} className="border border-black px-1.5 py-1 text-right font-normal">
                      Jumlah
                    </td>
                    <td className="font-normal text-[13px]">{printStats.hadir}</td>
                    <td className="font-normal text-[13px]">{printStats.sakit}</td>
                    <td className="font-normal text-[13px]">{printStats.izin}</td>
                    <td className="font-normal text-[13px]">{printStats.alpa}</td>
                    <td className="font-normal text-[13px]">Total {printStats.total} siswa</td>
                  </tr>
                </tfoot>
              </table>
              <PrintSignature profil={profil} user={user} />
            </>
          );
        })()}
      </div>

      {feedback ? (
        <div
          role="status"
          className={`no-print rounded-xl border px-4 py-2.5 text-center text-sm ${
            feedback.type === 'ok'
              ? 'border-[var(--success)]/30 bg-[var(--success-bg)] text-[var(--success)]'
              : 'border-[var(--danger)]/30 bg-[var(--danger-bg)] text-[var(--danger)]'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <section className="no-print rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-4">
        {activeTab === 'input' ? (
          <div className="no-print grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
            {[
              { label: 'Total Siswa', val: presensiStats.total, tone: 'text-[var(--primary)]' },
              { label: 'Hadir', val: presensiStats.hadir, tone: 'text-[var(--success)]' },
              { label: 'Sakit', val: presensiStats.sakit, tone: 'text-fern-700' },
              { label: 'Izin', val: presensiStats.izin, tone: 'text-[var(--primary)]' },
              { label: 'Alpa', val: presensiStats.alpa, tone: 'text-[var(--danger)]' },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)]/30 p-2 sm:p-3.5"
              >
                <div className="text-[9px] leading-tight text-[var(--text-muted)] sm:text-xs">{s.label}</div>
                <div className={`mt-0.5 text-base font-semibold sm:mt-1 sm:text-2xl ${s.tone}`}>{s.val}</div>
              </div>
            ))}
          </div>
        ) : null}

        {activeTab === 'input' ? (
          <div
            id="panel-presensi-input"
            className="space-y-4"
          >

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1 text-xs">
            <label htmlFor="presensi-tanggal" className="block font-semibold text-[var(--text-muted)]">
              Tanggal *
            </label>
            <DatePickerInput
              id="presensi-tanggal"
              required
              value={tanggal}
              onChange={(val) => setTanggal(val)}
            />
          </div>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Kelas / Rombel *</span>
            <select
              value={kelas}
              onChange={(e) => setKelas(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
            >
              {withCurrentOption(kelasOptions, kelas).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Jam Ke- *</span>
            <input
              value={jamKe}
              onChange={(e) => setJamKe(e.target.value)}
              placeholder="Contoh: Jam ke-1, Jam ke-2"
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
            />
          </label>
        </div>

        {isCalendarLoading ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-6 text-sm text-[var(--text-muted)]">
            <CircleNotch size={16} className="animate-spin" aria-hidden="true" />
            <span>Memeriksa kalender pendidikan...</span>
          </div>
        ) : isHolidayDate ? (
          <div
            role="status"
            className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-4 py-6 text-center text-sm text-[var(--danger)]"
          >
            <p className="font-semibold">
              Tanggal {formatTanggalIndo(tanggal)} adalah hari libur / tanggal merah
              {holidayInfo.label ? ` — ${holidayInfo.label}` : ''}.
            </p>
            <p className="mt-1 text-xs">
              Siswa tidak ditampilkan dan daftar hadir tidak dapat diisi pada hari libur atau tanggal merah.
            </p>
          </div>
        ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label="Daftar Hadir Siswa"
          data-empty={students.length === 0 ? '' : undefined}
          className="table-wrapper rounded-xl border border-[var(--border-subtle)]"
        >
          <table className={`text-left text-[10px] sm:text-xs ${students.length > 0 ? 'min-w-[640px]' : 'w-full'}`}>
            <thead className="bg-[var(--surface-muted)] text-[13px] font-normal uppercase text-[var(--text-muted)] sm:text-xs">
              <tr>
                <th scope="col" className="border-b border-r border-[var(--border-subtle)] px-2 py-1.5 sm:px-3 sm:py-2.5">No</th>
                <th scope="col" className="border-b border-r border-[var(--border-subtle)] px-2 py-1.5 sm:px-3 sm:py-2.5">NIS</th>
                <th scope="col" className="border-b border-r border-[var(--border-subtle)] px-2 py-1.5 sm:px-3 sm:py-2.5">Nama Siswa</th>
                <th scope="col" className="border-b border-r border-[var(--border-subtle)] px-2 py-1.5 sm:px-3 sm:py-2.5">Kehadiran</th>
                <th scope="col" className="border-b border-[var(--border-subtle)] px-2 py-1.5 sm:px-3 sm:py-2.5">Catatan</th>
              </tr>
            </thead>
            <tbody>
              {students.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-5 text-center text-[10px] text-[var(--text-muted)] sm:px-4 sm:py-6 sm:text-xs">
                    Belum ada siswa di kelas {kelas}. Klik <strong>+ Tambah Siswa</strong>.
                  </td>
                </tr>
              ) : (
                students.map((s, idx) => {
                  const st = statuses[s.id]?.status ?? 'H';
                  return (
                    <tr key={s.id} className="group transition-colors hover:bg-[var(--surface-muted)]/70">
                      <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-[10px] text-[var(--text-muted)] sm:px-3 sm:py-2 sm:text-xs">{idx + 1}</td>
                      <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 font-mono text-[10px] sm:px-3 sm:py-2 sm:text-xs">{s.nis}</td>
                      <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 font-medium sm:px-3 sm:py-2">{s.nama}</td>
                      <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-3 py-2">
                        <div
                          role="group"
                          aria-label={`Kehadiran ${s.nama}`}
                          className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-0.5"
                        >
                          {(['H', 'S', 'I', 'A'] as const).map((code) => {
                            const active = st === code;
                            return (
                              <button
                                key={code}
                                type="button"
                                onClick={() => setKehadiran(s.id, code)}
                                aria-pressed={active}
                                aria-label={`${s.nama}: ${STATUS_LABEL[code]}`}
                                className={`inline-flex min-h-[30px] min-w-[34px] items-center justify-center rounded-md px-2 text-xs transition-colors cursor-pointer ${
                                  active
                                    ? `font-semibold ${STATUS_ACTIVE_CLASS[code]}`
                                    : 'font-medium text-[var(--text-muted)] hover:bg-[var(--surface)]/80 hover:text-[var(--text)]'
                                }`}
                              >
                                {code}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="border-b border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 sm:px-3 sm:py-2">
                        <input
                          type="text"
                          placeholder="Opsional"
                          value={statuses[s.id]?.catatan ?? ''}
                          onChange={(e) => setCatatan(s.id, e.target.value, st)}
                          className="w-full min-h-[34px] rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2 text-[10px] sm:text-xs"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          {editingId !== null ? (
            <button
              type="button"
              onClick={resetEditMode}
              className="btn-action min-h-[46px] rounded-[20px] border border-[var(--border-subtle)] px-5 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer max-sm:w-full"
            >
              Batal Edit
            </button>
          ) : null}
          <button
            type="button"
            disabled={saveMut.isPending || students.length === 0 || isHolidayDate || isCalendarLoading}
            onClick={() => saveMut.mutate()}
            className="btn-action inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[20px] bg-[var(--primary)] px-6 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-50 cursor-pointer max-sm:w-full"
          >
            <span>
              {saveMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </span>
          </button>
        </div>
          </div>
        ) : (
          <div id="panel-presensi-riwayat">
            <DataTable
              title="Riwayat Rekap Presensi Kelas"
              data={historyQuery.data?.items ?? []}
              columns={cols}
              searchPlaceholder="Cari presensi..."
              searchValue={historySearch}
              onSearchChange={setHistorySearch}
              hideToolbar
              emptyMessage="Belum ada rekap presensi tersimpan."
            />
          </div>
        )}
      </section>

      <ModalDialog
        open={siswaModalOpen}
        onClose={() => setSiswaModalOpen(false)}
        title={`Tambah Siswa (${kelas})`}
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            saveSiswaMut.mutate();
          }}
          className="space-y-4"
        >
          {saveSiswaMut.error ? (
            <p role="alert" className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
              {saveSiswaMut.error.message}
            </p>
          ) : null}
          <div className="form-grid-2">
            <label className="form-field">
              <span className="form-label">NIS</span>
              <input
                placeholder="Contoh: 2026011"
                value={siswaForm.nis}
                onChange={(e) => setSiswaForm({ ...siswaForm, nis: e.target.value })}
                className="form-control"
              />
            </label>
            <label className="form-field">
              <span className="form-label">Jenis Kelamin</span>
              <select
                value={siswaForm.jk}
                onChange={(e) => setSiswaForm({ ...siswaForm, jk: e.target.value as 'L' | 'P' })}
                className="form-control"
              >
                <option value="L">Laki-laki (L)</option>
                <option value="P">Perempuan (P)</option>
              </select>
            </label>
          </div>
          <label className="form-field">
            <span className="form-label">Nama Lengkap Siswa *</span>
            <input
              required
              placeholder="Nama lengkap siswa"
              value={siswaForm.nama}
              onChange={(e) => setSiswaForm({ ...siswaForm, nama: e.target.value })}
              className="form-control"
            />
          </label>
          <div className="form-actions">
            <button
              type="button"
              onClick={() => setSiswaModalOpen(false)}
              className="min-h-[44px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saveSiswaMut.isPending}
              className="min-h-[44px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              {saveSiswaMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <DocPreviewModal
        open={previewPresensi !== null}
        onClose={() => setPreviewPresensi(null)}
        title={
          previewPresensi
            ? `Presensi Kelas ${previewPresensi.kelas}`
            : 'Detail Presensi Siswa'
        }
        subtitle={
          previewPresensi
            ? `${formatTanggalIndo(previewPresensi.tanggal)} · ${previewPresensi.jamKe}`
            : undefined
        }
        extraContent={
          previewPresensi ? (
            <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-[var(--surface-muted)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-2.5 py-2 font-medium">No</th>
                    <th className="px-2.5 py-2 font-medium">NIS</th>
                    <th className="px-2.5 py-2 font-medium">Nama Siswa</th>
                    <th className="px-2.5 py-2 font-medium">Status</th>
                    <th className="px-2.5 py-2 font-medium">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {previewPresensi.students.map((s, idx) => (
                    <tr key={s.id}>
                      <td className="px-2.5 py-1.5 text-[var(--text-muted)]">{idx + 1}</td>
                      <td className="px-2.5 py-1.5 font-mono text-[11px]">{s.nis || '-'}</td>
                      <td className="px-2.5 py-1.5 font-medium">{s.nama}</td>
                      <td className="px-2.5 py-1.5">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_ACTIVE_CLASS[s.status]}`}
                        >
                          {STATUS_LABEL[s.status]}
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5 text-[var(--text-muted)]">{s.catatan || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null
        }
        onEdit={previewPresensi ? () => void openEdit(previewPresensi.id) : undefined}
        onPrint={previewPresensi ? () => setPrintPresensi(previewPresensi) : undefined}
      />
    </div>
  );
}

const BAHAN_RICH_KEYS = ['tujuan', 'uraian', 'rangkuman', 'sumber'] as const;
type BahanRichKey = (typeof BAHAN_RICH_KEYS)[number];
const BAHAN_RICH_LABELS: Record<BahanRichKey, string> = {
  tujuan: 'Tujuan Pembelajaran',
  uraian: 'Uraian Materi',
  rangkuman: 'Rangkuman',
  sumber: 'Sumber Belajar',
};

const EMPTY_BAHAN_DATA = {
  alokasi: '',
  tujuan: '',
  uraian: '',
  rangkuman: '',
  sumber: '',
};

function emptyBahanForm(kelas: string, tahunPelajaran: string, semester: 'Ganjil' | 'Genap') {
  return {
    kelas,
    tahunPelajaran,
    semester,
    judul: '',
    jenis: JENIS_BAHAN_OPTIONS[0] as string,
    tautan: '',
    keterangan: '',
    data: { ...EMPTY_BAHAN_DATA },
  };
}

export function BahanAjarView({ user }: { user: UserSession }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const masterKelasOptions = useKelasOptions();
  const { profil, isLoaded, tahun, setTahun, semester, setSemester, tahunOptions } = usePeriodeFilter();
  const { allKelasOptions } = useJadwalGuru(user, {
    tahunPelajaran: tahun,
    semester,
    enabled: isLoaded,
  });
  const kelasOptions = allKelasOptions.length > 0 ? allKelasOptions : masterKelasOptions;
  const query = useQuery({
    queryKey: ['bahan-ajar', tahun, semester],
    queryFn: () => api.listBahanAjar({ tahunPelajaran: tahun, semester }),
    enabled: isLoaded,
  });
  const profilGuruQuery = useQuery({
    queryKey: ['profil-guru'],
    queryFn: () => (api.getGuruProfil ? api.getGuruProfil() : Promise.resolve(null)),
    staleTime: 5 * 60 * 1000,
  });

  const [kelasFilter, setKelasFilter] = useState('');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [previewItem, setPreviewItem] = useState<BahanAjarItem | null>(null);
  const [printItem, setPrintItem] = useState<BahanAjarItem | null>(null);
  const [form, setForm] = useState(() =>
    emptyBahanForm(kelasOptions[0] ?? (KELAS_OPTIONS[0] as string), tahun, semester),
  );
  const [initialForm, setInitialForm] = useState<ReturnType<typeof emptyBahanForm> | null>(null);

  useEffect(() => {
    setKelasFilter('');
    setSearch('');
  }, [tahun, semester]);

  useEffect(() => {
    if (!printItem || profilGuruQuery.isLoading) return;
    const timer = window.setTimeout(() => {
      window.print();
      setPrintItem(null);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [printItem, profilGuruQuery.isLoading]);

  const openAdd = () => {
    setEditingId(null);
    const defaultKelas = kelasFilter || kelasOptions[0] || KELAS_OPTIONS[0];
    const fresh = emptyBahanForm(defaultKelas, tahun, semester);
    setForm(fresh);
    setInitialForm({ ...fresh, data: { ...fresh.data } });
    setModalOpen(true);
  };

  const openEdit = (r: BahanAjarItem) => {
    setEditingId(r.id);
    const loaded = {
      kelas: r.kelas,
      tahunPelajaran: r.tahunPelajaran || tahun,
      semester: (r.semester === 'Genap' ? 'Genap' : 'Ganjil') as 'Ganjil' | 'Genap',
      judul: r.judul,
      jenis: r.jenis,
      tautan: r.tautan || '',
      keterangan: r.keterangan || '',
      data: {
        alokasi: r.data?.alokasi ?? '',
        tujuan: r.data?.tujuan ?? '',
        uraian: r.data?.uraian ?? '',
        rangkuman: r.data?.rangkuman ?? '',
        sumber: r.data?.sumber ?? '',
      },
    };
    setForm(loaded);
    setInitialForm({ ...loaded, data: { ...loaded.data } });
    setModalOpen(true);
  };

  const isBahanDirty = useMemo(() => {
    if (!modalOpen || !initialForm) return false;
    return JSON.stringify(form) !== JSON.stringify(initialForm);
  }, [modalOpen, form, initialForm]);

  const handleCancelModal = async () => {
    if (isBahanDirty) {
      const yakin = await confirm({
        title: 'Buang perubahan?',
        description: 'Perubahan pada bahan ajar belum disimpan dan akan hilang.',
        confirmLabel: 'Ya, Tutup',
      });
      if (!yakin) return;
    }
    setModalOpen(false);
  };

  const saveMut = useMutation({
    mutationFn: () =>
      editingId !== null ? api.updateBahanAjar(editingId, form) : api.createBahanAjar(form),
    onSuccess: () => {
      setModalOpen(false);
      setEditingId(null);
      void qc.invalidateQueries({ queryKey: ['bahan-ajar'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const delMut = useMutation({
    mutationFn: (id: number) => api.deleteBahanAjar(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['bahan-ajar'] }),
  });

  const items = useMemo(() => query.data?.items ?? [], [query.data?.items]);
  const filtered = useMemo(
    () => (kelasFilter ? items.filter((item) => item.kelas === kelasFilter) : items),
    [items, kelasFilter],
  );
  const searched = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return filtered;
    return filtered.filter((item) =>
      [
        item.judul,
        item.jenis,
        item.kelas,
        item.data?.alokasi ?? '',
        item.keterangan ?? '',
        item.tahunPelajaran ?? '',
        item.semester ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [filtered, search]);
  const kelasList = useMemo(
    () => Array.from(new Set(items.map((item) => item.kelas))).sort((a, b) => a.localeCompare(b)),
    [items],
  );

  const setData = (key: keyof typeof EMPTY_BAHAN_DATA, value: string) =>
    setForm((prev) => ({ ...prev, data: { ...prev.data, [key]: value } }));

  const rich = useRichMultiForm<BahanRichKey>({
    keys: BAHAN_RICH_KEYS,
    labels: BAHAN_RICH_LABELS,
    getValue: (key) => form.data[key] ?? '',
    applyValues: (patch) =>
      setForm((prev) => ({ ...prev, data: { ...prev.data, ...patch } })),
    resetTrigger: `${modalOpen}-${editingId ?? 'new'}`,
  });

  const tujuanBind = rich.bindField('tujuan');
  const uraianBind = rich.bindField('uraian');
  const rangkumanBind = rich.bindField('rangkuman');
  const sumberBind = rich.bindField('sumber');

  const cols = useMemo<ColumnDef<BahanAjarItem, unknown>[]>(
    () => [
      {
        accessorKey: 'judul',
        header: 'Judul / Materi',
        cell: ({ row }) => <div className="max-w-xs font-medium">{row.original.judul}</div>,
      },
      { accessorKey: 'jenis', header: 'Jenis' },
      { accessorKey: 'kelas', header: 'Kelas' },
      {
        id: 'alokasi',
        header: 'Alokasi',
        cell: ({ row }) => <span className="text-xs">{row.original.data?.alokasi || '-'}</span>,
      },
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
              <span>Buka File</span>
            </a>
          ) : (
            '-'
          );
        },
      },
      {
        id: 'aksi',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <TableRowActions
            label={`Aksi bahan ajar ${row.original.judul}`}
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
                onSelect: () => setPrintItem(row.original),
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
                    title: 'Hapus bahan ajar?',
                    description: `Bahan ajar "${row.original.judul}" akan dihapus.`,
                  });
                  if (yakin) delMut.mutate(row.original.id);
                },
              },
            ]}
          />
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [delMut],
  );

  return (
    <div className="space-y-5">
      <div className="no-print">
        <h1 className="text-[13px] font-medium">Bahan Ajar / Materi Pembelajaran</h1>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-center">
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:justify-center">
          <div className="filter-row-scroll max-sm:mx-auto">
            <PeriodeFilterSelects
              tahun={tahun}
              onTahunChange={setTahun}
              tahunOptions={tahunOptions}
              semester={semester}
              onSemesterChange={setSemester}
            />
            <select
              aria-label="Filter kelas"
              value={kelasFilter}
              onChange={(e) => setKelasFilter(e.target.value)}
              className="filter-select min-h-[44px]"
            >
              <option value="">Semua Kelas</option>
              {kelasList.map((kelas) => (
                <option key={kelas} value={kelas}>
                  {kelas}
                </option>
              ))}
            </select>
          </div>
          <search className="relative w-full sm:w-64">
            <MagnifyingGlass
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul, jenis, atau kelas..."
              aria-label="Cari bahan ajar..."
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] pl-9 pr-3 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
            />
          </search>
        </div>
        <div className="action-row-scroll max-sm:mx-auto">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={searched.length === 0}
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
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span>Tambah Bahan Ajar</span>
          </button>
        </div>
      </div>

      {printItem ? (
        <BahanAjarDocument item={printItem} profil={profil} user={user} />
      ) : (
        <BahanAjarListDocument
          items={searched}
          profil={profil}
          user={user}
          tahun={tahun}
          semester={semester}
        />
      )}

      <section className="no-print rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]">
        <DataTable
          title="Daftar Bahan Ajar Saya"
          data={searched}
          columns={cols}
          hideToolbar
          emptyMessage="Belum ada bahan ajar."
        />
      </section>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="lg"
        title={editingId !== null ? 'Edit Bahan Ajar / Media' : 'Tambah Bahan Ajar / Media'}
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

          <fieldset className="form-section">
            <legend className="form-section-title float-left w-full">
              Identitas Dokumen
            </legend>
            <div className="clear-both form-grid-2">
              <label className="form-field">
                <span className="form-label">Tahun Pelajaran *</span>
                <select
                  value={form.tahunPelajaran}
                  onChange={(e) => setForm({ ...form, tahunPelajaran: e.target.value })}
                  className="form-control form-control-surface"
                >
                  {withCurrentOption(tahunOptions, form.tahunPelajaran).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span className="form-label">Semester *</span>
                <select
                  value={form.semester}
                  onChange={(e) =>
                    setForm({ ...form, semester: e.target.value as 'Ganjil' | 'Genap' })
                  }
                  className="form-control form-control-surface"
                >
                  <option value="Ganjil">Ganjil (Jul–Des)</option>
                  <option value="Genap">Genap (Jan–Jun)</option>
                </select>
              </label>
              <label className="form-field">
                <span className="form-label">Kelas / Rombel *</span>
                <select
                  value={form.kelas}
                  onChange={(e) => setForm({ ...form, kelas: e.target.value })}
                  className="form-control form-control-surface"
                >
                  {withCurrentOption(kelasOptions, form.kelas).map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span className="form-label">Jenis Bahan Ajar *</span>
                <select
                  value={form.jenis}
                  onChange={(e) => setForm({ ...form, jenis: e.target.value })}
                  className="form-control form-control-surface"
                >
                  {JENIS_BAHAN_OPTIONS.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span className="form-label">Judul Materi / Bab *</span>
                <input
                  required
                  placeholder="Contoh: Bab 3 - Jaringan Komputer"
                  value={form.judul}
                  onChange={(e) => setForm({ ...form, judul: e.target.value })}
                  className="form-control form-control-surface"
                />
              </label>
              <label className="form-field">
                <span className="form-label">Alokasi Waktu</span>
                <input
                  placeholder="Contoh: 2 x 40 menit"
                  value={form.data.alokasi}
                  onChange={(e) => setData('alokasi', e.target.value)}
                  className="form-control form-control-surface"
                />
              </label>
            </div>
          </fieldset>

          <fieldset className="form-section">
            <legend className="form-section-title float-left w-full">
              Isi Bahan Ajar
            </legend>
            <div className="clear-both space-y-3.5">
              <DocFormatToolbar
                activeFieldId={rich.activeKey ? `bahan-${rich.activeKey}` : undefined}
                activeFieldLabel={rich.activeFieldLabel}
                formatState={rich.formatState}
                onCommand={rich.onCommand}
                onTidyActive={rich.tidyActive}
                onClearActiveFormat={rich.clearActiveFormat}
                onTidyAll={rich.tidyAll}
                feedbackMessage={rich.feedback}
                canUndo={rich.canUndo}
                onUndo={rich.undo}
                compact
                ariaLabel="Alat format tulisan Bahan Ajar"
              />

              <div className="form-field">
                <span id="bahan-lbl-tujuan" onClick={tujuanBind.focus} className="form-label cursor-pointer">
                  Tujuan Pembelajaran
                </span>
                <DocRichField
                  id="bahan-tujuan"
                  labelId="bahan-lbl-tujuan"
                  minRows={2}
                  placeholder="Tujuan yang ingin dicapai pada materi ini"
                  value={form.data.tujuan}
                  onChange={(val) => setData('tujuan', val)}
                  onActivate={tujuanBind.onActivate}
                  onSelectionChange={tujuanBind.onSelectionChange}
                  registerElement={tujuanBind.registerElement}
                />
              </div>

              <div className="form-field">
                <span id="bahan-lbl-uraian" onClick={uraianBind.focus} className="form-label cursor-pointer">
                  Uraian Materi
                </span>
                <DocRichField
                  id="bahan-uraian"
                  labelId="bahan-lbl-uraian"
                  minRows={5}
                  placeholder="Uraian materi pembelajaran, boleh berupa poin atau penomoran"
                  value={form.data.uraian}
                  onChange={(val) => setData('uraian', val)}
                  onActivate={uraianBind.onActivate}
                  onSelectionChange={uraianBind.onSelectionChange}
                  registerElement={uraianBind.registerElement}
                />
              </div>

              <div className="form-grid-2">
                <div className="form-field">
                  <span id="bahan-lbl-rangkuman" onClick={rangkumanBind.focus} className="form-label cursor-pointer">
                    Rangkuman
                  </span>
                  <DocRichField
                    id="bahan-rangkuman"
                    labelId="bahan-lbl-rangkuman"
                    minRows={2}
                    placeholder="Ringkasan materi"
                    value={form.data.rangkuman}
                    onChange={(val) => setData('rangkuman', val)}
                    onActivate={rangkumanBind.onActivate}
                    onSelectionChange={rangkumanBind.onSelectionChange}
                    registerElement={rangkumanBind.registerElement}
                  />
                </div>
                <div className="form-field">
                  <span id="bahan-lbl-sumber" onClick={sumberBind.focus} className="form-label cursor-pointer">
                    Sumber Belajar
                  </span>
                  <DocRichField
                    id="bahan-sumber"
                    labelId="bahan-lbl-sumber"
                    minRows={2}
                    placeholder="Buku halaman, modul, video, atau referensi lain"
                    value={form.data.sumber}
                    onChange={(val) => setData('sumber', val)}
                    onActivate={sumberBind.onActivate}
                    onSelectionChange={sumberBind.onSelectionChange}
                    registerElement={sumberBind.registerElement}
                  />
                </div>
              </div>
            </div>
          </fieldset>

          <fieldset className="form-section">
            <legend className="form-section-title float-left w-full">
              Pelengkap
            </legend>
            <div className="clear-both space-y-3.5">
              <div className="form-field">
                <label htmlFor="bahan-tautan" className="form-label">
                  Tautan / File Bahan Ajar
                </label>
                <FileUploadField
                  id="bahan-tautan"
                  kind="dokumen"
                  value={form.tautan}
                  onChange={(url) => setForm({ ...form, tautan: url })}
                  placeholder="https://drive.google.com/... atau unggah PDF/PPT/Word"
                  inputClassName="form-control form-control-surface flex-1"
                />
              </div>
              <label className="form-field">
                <span className="form-label">Keterangan</span>
                <input
                  placeholder="Halaman buku / catatan penggunaan"
                  value={form.keterangan}
                  onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                  className="form-control form-control-surface"
                />
              </label>
            </div>
          </fieldset>

          <div className="form-actions">
            <button
              type="button"
              onClick={() => void handleCancelModal()}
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
        title={previewItem?.judul || 'Pratinjau Bahan Ajar'}
        subtitle={
          previewItem
            ? `${previewItem.jenis} · Kelas ${previewItem.kelas} · ${previewItem.tahunPelajaran || tahun} Semester ${previewItem.semester || semester}`
            : undefined
        }
        sections={
          previewItem
            ? [
                {
                  fields: [
                    { label: 'Tujuan Pembelajaran', value: previewItem.data?.tujuan || '', rich: true },
                    { label: 'Uraian Materi', value: previewItem.data?.uraian || '', rich: true },
                    { label: 'Rangkuman', value: previewItem.data?.rangkuman || '', rich: true },
                    { label: 'Sumber Belajar', value: previewItem.data?.sumber || '', rich: true },
                    ...(safeHttpUrl(previewItem.tautan)
                      ? [
                          {
                            label: 'Tautan / File',
                            value: previewItem.tautan,
                            href: safeHttpUrl(previewItem.tautan) ?? undefined,
                          },
                        ]
                      : []),
                    { label: 'Keterangan', value: previewItem.keterangan || '-' },
                  ],
                },
              ]
            : []
        }
        onEdit={previewItem ? () => openEdit(previewItem) : undefined}
        onPrint={previewItem ? () => setPrintItem(previewItem) : undefined}
      />
    </div>
  );
}

const LKPD_RICH_KEYS = [
  'tujuan',
  'alatBahan',
  'langkahKerja',
  'pertanyaan',
  'kesimpulan',
  'deskripsi',
] as const;
type LkpdRichKey = (typeof LKPD_RICH_KEYS)[number];
const LKPD_RICH_LABELS: Record<LkpdRichKey, string> = {
  tujuan: 'Tujuan Pembelajaran',
  alatBahan: 'Alat dan Bahan',
  langkahKerja: 'Langkah Kerja',
  pertanyaan: 'Pertanyaan / Tugas',
  kesimpulan: 'Kesimpulan',
  deskripsi: 'Deskripsi / Petunjuk Kerja Siswa',
};

const EMPTY_LKPD_DATA = {
  alokasi: '',
  tujuan: '',
  alatBahan: '',
  langkahKerja: '',
  pertanyaan: '',
  kesimpulan: '',
};

function emptyLkpdForm(kelas: string, tahunPelajaran: string, semester: 'Ganjil' | 'Genap') {
  return {
    kelas,
    tahunPelajaran,
    semester,
    judul: '',
    jenis: JENIS_LKPD_OPTIONS[0] as string,
    tautan: '',
    deskripsi: '',
    data: { ...EMPTY_LKPD_DATA },
  };
}

export function LkpdView({ user }: { user: UserSession }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const masterKelasOptions = useKelasOptions();
  const { profil, isLoaded, tahun, setTahun, semester, setSemester, tahunOptions } = usePeriodeFilter();
  const { allKelasOptions } = useJadwalGuru(user, {
    tahunPelajaran: tahun,
    semester,
    enabled: isLoaded,
  });
  const kelasOptions = allKelasOptions.length > 0 ? allKelasOptions : masterKelasOptions;
  const query = useQuery({
    queryKey: ['lkpd', tahun, semester],
    queryFn: () => api.listLkpd({ tahunPelajaran: tahun, semester }),
    enabled: isLoaded,
  });
  const profilGuruQuery = useQuery({
    queryKey: ['profil-guru'],
    queryFn: () => (api.getGuruProfil ? api.getGuruProfil() : Promise.resolve(null)),
    staleTime: 5 * 60 * 1000,
  });

  const [kelasFilter, setKelasFilter] = useState('');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [previewItem, setPreviewItem] = useState<LkpdItem | null>(null);
  const [printItem, setPrintItem] = useState<LkpdItem | null>(null);
  const [form, setForm] = useState(() =>
    emptyLkpdForm(kelasOptions[0] ?? (KELAS_OPTIONS[0] as string), tahun, semester),
  );
  const [initialForm, setInitialForm] = useState<ReturnType<typeof emptyLkpdForm> | null>(null);

  useEffect(() => {
    setKelasFilter('');
    setSearch('');
  }, [tahun, semester]);

  useEffect(() => {
    if (!printItem || profilGuruQuery.isLoading) return;
    const timer = window.setTimeout(() => {
      window.print();
      setPrintItem(null);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [printItem, profilGuruQuery.isLoading]);

  const openAdd = () => {
    setEditingId(null);
    const defaultKelas = kelasFilter || kelasOptions[0] || KELAS_OPTIONS[0];
    const fresh = emptyLkpdForm(defaultKelas, tahun, semester);
    setForm(fresh);
    setInitialForm({ ...fresh, data: { ...fresh.data } });
    setModalOpen(true);
  };

  const openEdit = (r: LkpdItem) => {
    setEditingId(r.id);
    const loaded = {
      kelas: r.kelas,
      tahunPelajaran: r.tahunPelajaran || tahun,
      semester: (r.semester === 'Genap' ? 'Genap' : 'Ganjil') as 'Ganjil' | 'Genap',
      judul: r.judul,
      jenis: r.jenis,
      tautan: r.tautan || '',
      deskripsi: r.deskripsi || '',
      data: {
        alokasi: r.data?.alokasi ?? '',
        tujuan: r.data?.tujuan ?? '',
        alatBahan: r.data?.alatBahan ?? '',
        langkahKerja: r.data?.langkahKerja ?? '',
        pertanyaan: r.data?.pertanyaan ?? '',
        kesimpulan: r.data?.kesimpulan ?? '',
      },
    };
    setForm(loaded);
    setInitialForm({ ...loaded, data: { ...loaded.data } });
    setModalOpen(true);
  };

  const isLkpdDirty = useMemo(() => {
    if (!modalOpen || !initialForm) return false;
    return JSON.stringify(form) !== JSON.stringify(initialForm);
  }, [modalOpen, form, initialForm]);

  const handleCancelModal = async () => {
    if (isLkpdDirty) {
      const yakin = await confirm({
        title: 'Buang perubahan?',
        description: 'Perubahan pada dokumen LKPD belum disimpan dan akan hilang.',
        confirmLabel: 'Ya, Tutup',
      });
      if (!yakin) return;
    }
    setModalOpen(false);
  };

  const saveMut = useMutation({
    mutationFn: () => (editingId !== null ? api.updateLkpd(editingId, form) : api.createLkpd(form)),
    onSuccess: () => {
      setModalOpen(false);
      setEditingId(null);
      void qc.invalidateQueries({ queryKey: ['lkpd'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const delMut = useMutation({
    mutationFn: (id: number) => api.deleteLkpd(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['lkpd'] }),
  });

  const items = useMemo(() => query.data?.items ?? [], [query.data?.items]);
  const filtered = useMemo(
    () => (kelasFilter ? items.filter((item) => item.kelas === kelasFilter) : items),
    [items, kelasFilter],
  );
  const searched = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return filtered;
    return filtered.filter((item) =>
      [
        item.judul,
        item.jenis,
        item.kelas,
        item.data?.alokasi ?? '',
        item.deskripsi ?? '',
        item.tahunPelajaran ?? '',
        item.semester ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [filtered, search]);
  const kelasList = useMemo(
    () => Array.from(new Set(items.map((item) => item.kelas))).sort((a, b) => a.localeCompare(b)),
    [items],
  );

  const setData = (key: keyof typeof EMPTY_LKPD_DATA, value: string) =>
    setForm((prev) => ({ ...prev, data: { ...prev.data, [key]: value } }));

  const rich = useRichMultiForm<LkpdRichKey>({
    keys: LKPD_RICH_KEYS,
    labels: LKPD_RICH_LABELS,
    getValue: (key) => (key === 'deskripsi' ? form.deskripsi : form.data[key] ?? ''),
    applyValues: (patch) =>
      setForm((prev) => {
        const nextData = { ...prev.data };
        let nextDeskripsi = prev.deskripsi;
        for (const [k, v] of Object.entries(patch)) {
          if (v === undefined) continue;
          if (k === 'deskripsi') nextDeskripsi = v;
          else nextData[k as keyof typeof EMPTY_LKPD_DATA] = v;
        }
        return { ...prev, deskripsi: nextDeskripsi, data: nextData };
      }),
    resetTrigger: `${modalOpen}-${editingId ?? 'new'}`,
  });

  const tujuanBind = rich.bindField('tujuan');
  const alatBind = rich.bindField('alatBahan');
  const langkahBind = rich.bindField('langkahKerja');
  const pertanyaanBind = rich.bindField('pertanyaan');
  const kesimpulanBind = rich.bindField('kesimpulan');
  const deskripsiBind = rich.bindField('deskripsi');

  const cols = useMemo<ColumnDef<LkpdItem, unknown>[]>(
    () => [
      {
        accessorKey: 'judul',
        header: 'Judul LKPD',
        cell: ({ row }) => <div className="max-w-xs font-medium">{row.original.judul}</div>,
      },
      { accessorKey: 'jenis', header: 'Jenis' },
      { accessorKey: 'kelas', header: 'Kelas' },
      {
        id: 'alokasi',
        header: 'Alokasi',
        cell: ({ row }) => <span className="text-xs">{row.original.data?.alokasi || '-'}</span>,
      },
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
              <span>Buka File</span>
            </a>
          ) : (
            '-'
          );
        },
      },
      {
        id: 'aksi',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <TableRowActions
            label={`Aksi LKPD ${row.original.judul}`}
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
                onSelect: () => setPrintItem(row.original),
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
                    title: 'Hapus LKPD?',
                    description: `LKPD "${row.original.judul}" akan dihapus.`,
                  });
                  if (yakin) delMut.mutate(row.original.id);
                },
              },
            ]}
          />
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [delMut],
  );

  return (
    <div className="space-y-5">
      <div className="no-print">
        <h1 className="text-[13px] font-medium">Lembar Kerja Peserta Didik (LKPD)</h1>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-center">
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:justify-center">
          <div className="filter-row-scroll max-sm:mx-auto">
            <PeriodeFilterSelects
              tahun={tahun}
              onTahunChange={setTahun}
              tahunOptions={tahunOptions}
              semester={semester}
              onSemesterChange={setSemester}
            />
            <select
              aria-label="Filter kelas"
              value={kelasFilter}
              onChange={(e) => setKelasFilter(e.target.value)}
              className="filter-select min-h-[44px]"
            >
              <option value="">Semua Kelas</option>
              {kelasList.map((kelas) => (
                <option key={kelas} value={kelas}>
                  {kelas}
                </option>
              ))}
            </select>
          </div>
          <search className="relative w-full sm:w-64">
            <MagnifyingGlass
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul, jenis, atau kelas..."
              aria-label="Cari LKPD..."
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] pl-9 pr-3 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
            />
          </search>
        </div>
        <div className="action-row-scroll max-sm:mx-auto">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={searched.length === 0}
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
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span>Tambah LKPD</span>
          </button>
        </div>
      </div>

      {printItem ? (
        <LkpdDocument item={printItem} profil={profil} user={user} />
      ) : (
        <LkpdListDocument
          items={searched}
          profil={profil}
          user={user}
          tahun={tahun}
          semester={semester}
        />
      )}

      <section className="no-print rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]">
        <DataTable
          title="Daftar LKPD Saya"
          data={searched}
          columns={cols}
          hideToolbar
          emptyMessage="Belum ada LKPD."
        />
      </section>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="lg"
        title={editingId !== null ? 'Edit Dokumen LKPD' : 'Tambah Dokumen LKPD'}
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

          <fieldset className="form-section">
            <legend className="form-section-title float-left w-full">
              Identitas Dokumen
            </legend>
            <div className="clear-both form-grid-2">
              <label className="form-field">
                <span className="form-label">Tahun Pelajaran *</span>
                <select
                  value={form.tahunPelajaran}
                  onChange={(e) => setForm({ ...form, tahunPelajaran: e.target.value })}
                  className="form-control form-control-surface"
                >
                  {withCurrentOption(tahunOptions, form.tahunPelajaran).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span className="form-label">Semester *</span>
                <select
                  value={form.semester}
                  onChange={(e) =>
                    setForm({ ...form, semester: e.target.value as 'Ganjil' | 'Genap' })
                  }
                  className="form-control form-control-surface"
                >
                  <option value="Ganjil">Ganjil (Jul–Des)</option>
                  <option value="Genap">Genap (Jan–Jun)</option>
                </select>
              </label>
              <label className="form-field">
                <span className="form-label">Kelas / Rombel *</span>
                <select
                  value={form.kelas}
                  onChange={(e) => setForm({ ...form, kelas: e.target.value })}
                  className="form-control form-control-surface"
                >
                  {withCurrentOption(kelasOptions, form.kelas).map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span className="form-label">Jenis LKPD *</span>
                <select
                  value={form.jenis}
                  onChange={(e) => setForm({ ...form, jenis: e.target.value })}
                  className="form-control form-control-surface"
                >
                  {JENIS_LKPD_OPTIONS.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span className="form-label">Judul LKPD / Aktivitas *</span>
                <input
                  required
                  placeholder="Contoh: LKPD 02 - Praktik Spreadsheet"
                  value={form.judul}
                  onChange={(e) => setForm({ ...form, judul: e.target.value })}
                  className="form-control form-control-surface"
                />
              </label>
              <label className="form-field">
                <span className="form-label">Alokasi Waktu</span>
                <input
                  placeholder="Contoh: 2 x 40 menit"
                  value={form.data.alokasi}
                  onChange={(e) => setData('alokasi', e.target.value)}
                  className="form-control form-control-surface"
                />
              </label>
            </div>
          </fieldset>

          <fieldset className="form-section">
            <legend className="form-section-title float-left w-full">
              Isi LKPD
            </legend>
            <div className="clear-both space-y-3.5">
              <DocFormatToolbar
                activeFieldId={rich.activeKey ? `lkpd-${rich.activeKey}` : undefined}
                activeFieldLabel={rich.activeFieldLabel}
                formatState={rich.formatState}
                onCommand={rich.onCommand}
                onTidyActive={rich.tidyActive}
                onClearActiveFormat={rich.clearActiveFormat}
                onTidyAll={rich.tidyAll}
                feedbackMessage={rich.feedback}
                canUndo={rich.canUndo}
                onUndo={rich.undo}
                compact
                ariaLabel="Alat format tulisan LKPD"
              />

              <div className="form-grid-2">
                <div className="form-field">
                  <span id="lkpd-lbl-tujuan" onClick={tujuanBind.focus} className="form-label cursor-pointer">
                    Tujuan Pembelajaran
                  </span>
                  <DocRichField
                    id="lkpd-tujuan"
                    labelId="lkpd-lbl-tujuan"
                    minRows={2}
                    placeholder="Tujuan yang ingin dicapai melalui LKPD ini"
                    value={form.data.tujuan}
                    onChange={(val) => setData('tujuan', val)}
                    onActivate={tujuanBind.onActivate}
                    onSelectionChange={tujuanBind.onSelectionChange}
                    registerElement={tujuanBind.registerElement}
                  />
                </div>
                <div className="form-field">
                  <span id="lkpd-lbl-alat" onClick={alatBind.focus} className="form-label cursor-pointer">
                    Alat dan Bahan
                  </span>
                  <DocRichField
                    id="lkpd-alatBahan"
                    labelId="lkpd-lbl-alat"
                    minRows={2}
                    placeholder="Alat, bahan, atau media yang dibutuhkan"
                    value={form.data.alatBahan}
                    onChange={(val) => setData('alatBahan', val)}
                    onActivate={alatBind.onActivate}
                    onSelectionChange={alatBind.onSelectionChange}
                    registerElement={alatBind.registerElement}
                  />
                </div>
              </div>

              <div className="form-field">
                <span id="lkpd-lbl-langkah" onClick={langkahBind.focus} className="form-label cursor-pointer">
                  Langkah Kerja
                </span>
                <DocRichField
                  id="lkpd-langkahKerja"
                  labelId="lkpd-lbl-langkah"
                  minRows={4}
                  placeholder="1. ... 2. ... 3. ..."
                  value={form.data.langkahKerja}
                  onChange={(val) => setData('langkahKerja', val)}
                  onActivate={langkahBind.onActivate}
                  onSelectionChange={langkahBind.onSelectionChange}
                  registerElement={langkahBind.registerElement}
                />
              </div>

              <div className="form-field">
                <span id="lkpd-lbl-pertanyaan" onClick={pertanyaanBind.focus} className="form-label cursor-pointer">
                  Pertanyaan / Tugas
                </span>
                <DocRichField
                  id="lkpd-pertanyaan"
                  labelId="lkpd-lbl-pertanyaan"
                  minRows={4}
                  placeholder="Pertanyaan diskusi atau tugas yang dikerjakan siswa"
                  value={form.data.pertanyaan}
                  onChange={(val) => setData('pertanyaan', val)}
                  onActivate={pertanyaanBind.onActivate}
                  onSelectionChange={pertanyaanBind.onSelectionChange}
                  registerElement={pertanyaanBind.registerElement}
                />
              </div>

              <div className="form-field">
                <span id="lkpd-lbl-kesimpulan" onClick={kesimpulanBind.focus} className="form-label cursor-pointer">
                  Kesimpulan
                </span>
                <DocRichField
                  id="lkpd-kesimpulan"
                  labelId="lkpd-lbl-kesimpulan"
                  minRows={2}
                  placeholder="Kesimpulan atau penguatan konsep"
                  value={form.data.kesimpulan}
                  onChange={(val) => setData('kesimpulan', val)}
                  onActivate={kesimpulanBind.onActivate}
                  onSelectionChange={kesimpulanBind.onSelectionChange}
                  registerElement={kesimpulanBind.registerElement}
                />
              </div>
            </div>
          </fieldset>

          <fieldset className="form-section">
            <legend className="form-section-title float-left w-full">
              Pelengkap
            </legend>
            <div className="clear-both space-y-3.5">
              <div className="form-field">
                <label htmlFor="lkpd-tautan" className="form-label">
                  Tautan / File LKPD
                </label>
                <FileUploadField
                  id="lkpd-tautan"
                  kind="dokumen"
                  value={form.tautan}
                  onChange={(url) => setForm({ ...form, tautan: url })}
                  placeholder="https://drive.google.com/... atau unggah PDF/Word"
                  inputClassName="form-control form-control-surface flex-1"
                />
              </div>
              <div className="form-field">
                <span id="lkpd-lbl-deskripsi" onClick={deskripsiBind.focus} className="form-label cursor-pointer">
                  Deskripsi / Petunjuk Kerja Siswa
                </span>
                <DocRichField
                  id="lkpd-deskripsi"
                  labelId="lkpd-lbl-deskripsi"
                  minRows={2}
                  placeholder="Ringkasan aktivitas atau instruksi pengerjaan LKPD"
                  value={form.deskripsi}
                  onChange={(val) => setForm({ ...form, deskripsi: val })}
                  onActivate={deskripsiBind.onActivate}
                  onSelectionChange={deskripsiBind.onSelectionChange}
                  registerElement={deskripsiBind.registerElement}
                />
              </div>
            </div>
          </fieldset>

          <div className="form-actions">
            <button
              type="button"
              onClick={() => void handleCancelModal()}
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
        title={previewItem?.judul || 'Pratinjau LKPD'}
        subtitle={
          previewItem
            ? `${previewItem.jenis} · Kelas ${previewItem.kelas} · ${previewItem.tahunPelajaran || tahun} Semester ${previewItem.semester || semester}`
            : undefined
        }
        sections={
          previewItem
            ? [
                {
                  fields: [
                    { label: 'Tujuan Pembelajaran', value: previewItem.data?.tujuan || '', rich: true },
                    { label: 'Alat dan Bahan', value: previewItem.data?.alatBahan || '', rich: true },
                    { label: 'Langkah Kerja', value: previewItem.data?.langkahKerja || '', rich: true },
                    { label: 'Pertanyaan / Tugas', value: previewItem.data?.pertanyaan || '', rich: true },
                    { label: 'Kesimpulan', value: previewItem.data?.kesimpulan || '', rich: true },
                    {
                      label: 'Deskripsi / Petunjuk Kerja Siswa',
                      value: previewItem.deskripsi || '',
                      rich: true,
                    },
                    ...(safeHttpUrl(previewItem.tautan)
                      ? [
                          {
                            label: 'Tautan / File',
                            value: previewItem.tautan,
                            href: safeHttpUrl(previewItem.tautan) ?? undefined,
                          },
                        ]
                      : []),
                  ],
                },
              ]
            : []
        }
        onEdit={previewItem ? () => openEdit(previewItem) : undefined}
        onPrint={previewItem ? () => setPrintItem(previewItem) : undefined}
      />
    </div>
  );
}

export function SettingsView({ user, onLogout }: { user: UserSession; onLogout: () => void }) {
  const [sub, setSub] = useQueryTab('pengaturan_tab', 'profil', PENGATURAN_TAB_VALUES);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const passMut = useMutation({
    mutationFn: () => api.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
    },
  });

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[220px_1fr]">
      <div
        role="group"
        aria-label="Submenu Pengaturan"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-2 shadow-[var(--shadow)] h-fit space-y-1"
      >
        <button
          type="button"
          aria-pressed={sub === 'profil'}
          onClick={() => setSub('profil')}
          className={`w-full text-left min-h-[46px] rounded-xl px-3.5 text-sm transition-colors cursor-pointer ${
            sub === 'profil'
              ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] font-semibold'
              : 'text-[var(--text-muted)] font-medium hover:bg-[var(--nav-hover-bg)]'
          }`}
        >
          Profil Guru
        </button>
        <button
          type="button"
          aria-pressed={sub === 'keamanan'}
          onClick={() => setSub('keamanan')}
          className={`w-full text-left min-h-[46px] rounded-xl px-3.5 text-sm transition-colors cursor-pointer ${
            sub === 'keamanan'
              ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] font-semibold'
              : 'text-[var(--text-muted)] font-medium hover:bg-[var(--nav-hover-bg)]'
          }`}
        >
          Keamanan Akun
        </button>
      </div>

      {sub === 'profil' ? (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-6 shadow-[var(--shadow)] space-y-4">
          <div>
            <h1 className="text-lg font-semibold">Profil Guru</h1>
          </div>
          <div
            tabIndex={0}
            role="region"
            aria-label="Profil Guru"
            className="table-wrapper rounded-xl border border-[var(--border-subtle)]"
          >
            <table className="w-full text-left text-[10px] sm:text-xs">
              <tbody className="divide-y divide-[var(--border-subtle)]">
                <tr>
                  <th scope="row" className="w-32 border-r border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 font-medium text-[var(--text-muted)] sm:w-48 sm:px-4 sm:py-3">
                    Username
                  </th>
                  <td className="px-3 py-2 font-mono sm:px-4 sm:py-3">{user.username}</td>
                </tr>
                <tr>
                  <th scope="row" className="border-r border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 font-medium text-[var(--text-muted)] sm:px-4 sm:py-3">
                    Nama Guru
                  </th>
                  <td className="px-3 py-2 font-medium sm:px-4 sm:py-3">{user.nama}</td>
                </tr>
                <tr>
                  <th scope="row" className="border-r border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 font-medium text-[var(--text-muted)] sm:px-4 sm:py-3">
                    Mata Pelajaran Default
                  </th>
                  <td className="px-3 py-2 sm:px-4 sm:py-3">{user.mapel || '-'}</td>
                </tr>
                <tr>
                  <th scope="row" className="border-r border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 font-medium text-[var(--text-muted)] sm:px-4 sm:py-3">
                    Status
                  </th>
                  <td className="px-3 py-2 text-[var(--success)] font-medium sm:px-4 sm:py-3">Aktif</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-6 shadow-[var(--shadow)] space-y-6">
          <div>
            <h1 className="text-lg font-semibold">Keamanan Akun</h1>
          </div>

          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              passMut.mutate();
            }}
            className="max-w-sm space-y-3"
          >
            {passMut.error ? (
              <p role="alert" className="text-center text-sm text-[var(--danger)]">
                {passMut.error.message}
              </p>
            ) : null}
            {passMut.data ? (
              <p role="status" className="text-center text-sm text-[var(--success)]">
                {passMut.data.message}
              </p>
            ) : null}
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Password Saat Ini</span>
              <input
                type="password"
                name="current-password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Password Baru (min 6 karakter)</span>
              <input
                type="password"
                name="new-password"
                autoComplete="new-password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={passMut.isPending}
              className="btn-action min-h-[46px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              {passMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </form>

          <div className="-mx-6 border-t border-[var(--border-subtle)] px-6 pt-4">
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[46px] rounded-xl border border-[var(--danger)] px-4 text-sm font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
            >
              Keluar dari Sesi Sekarang
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

