import {
  JAM_KE_OPTIONS,
  JENIS_BAHAN_OPTIONS,
  JENIS_LKPD_OPTIONS,
  KELAS_OPTIONS,
  safeHttpUrl,
  type BahanAjarItem,
  type LkpdItem,
  type PresensiSummaryItem,
  type UserSession,
} from '@madrasah/shared';
import { CircleNotch, Link as LinkIcon, MagnifyingGlass, PencilSimple, Plus, Printer, Trash, UserPlus } from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { useKelasOptions, useLembagaProfil, withCurrentOption } from '../lib/useLembagaData';
import { useQueryTab } from '../lib/useQueryTab';
import { useConfirm } from './ConfirmDialog';
import { DataTable } from './DataTable';
import { DatePickerInput } from './DatePickerInput';
import { FileUploadField } from './FileUploadField';
import { ModalDialog } from './ModalDialog';
import { PrintKop, PrintSignature } from './PerangkatShared';
import { BahanAjarDocument, DocIdentity, LkpdDocument } from './PelaksanaanShared';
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

export function PresensiSiswaView({ user }: { user: UserSession }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const kelasOptions = useKelasOptions();
  const { profil } = useLembagaProfil();
  const [activeTab, setActiveTab] = useQueryTab('presensi_tab', 'input', PRESENSI_TAB_VALUES);
  const [historySearch, setHistorySearch] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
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
    queryKey: ['siswa', kelas],
    queryFn: () => api.listSiswaByKelas(kelas),
  });
  const historyQuery = useQuery({
    queryKey: ['presensi'],
    queryFn: () => api.listPresensi(),
  });

  const students = siswaQuery.data?.items ?? [];

  const presensiStats = useMemo(() => {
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
  }, [students, statuses]);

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
      { accessorKey: 'jamKe', header: 'Jam' },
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
          >
            <button
              type="button"
              onClick={() => void openEdit(row.original.id)}
              aria-label={`Edit presensi ${row.original.tanggal} ${row.original.kelas}`}
              title="Edit presensi"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              <PencilSimple size={14} />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const yakin = await confirm({
                  title: 'Hapus presensi?',
                  description: `Presensi tanggal ${row.original.tanggal} (${row.original.kelas}) akan dihapus.`,
                });
                if (yakin) {
                  delMut.mutate(row.original.id);
                }
              }}
              aria-label={`Hapus presensi ${row.original.tanggal} ${row.original.kelas}`}
              title="Hapus presensi"
              disabled={delMut.isPending}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--danger)]/40 px-2.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
            >
              {delMut.isPending && delMut.variables === row.original.id ? (
                <CircleNotch size={14} weight="bold" className="animate-spin" aria-hidden="true" />
              ) : (
                <Trash size={14} aria-hidden="true" />
              )}
              <span>Hapus</span>
            </button>
          </TableRowActions>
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
    <div className="space-y-6">
      <div className="no-print">
        <h1 className="text-[13px] font-medium">Daftar Hadir (Presensi) Siswa</h1>
      </div>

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
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-2 shadow-[var(--shadow)] sm:rounded-2xl sm:p-4"
          >
            <div className="text-[9px] leading-tight text-[var(--text-muted)] sm:text-xs">{s.label}</div>
            <div className={`mt-0.5 text-base font-semibold sm:mt-1 sm:text-2xl ${s.tone}`}>{s.val}</div>
          </div>
        ))}
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-start">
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
        <div className="flex flex-wrap items-center justify-end gap-2">
          {activeTab === 'input' ? (
            <button
              type="button"
              disabled={students.length === 0}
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
            disabled={students.length === 0}
            className="btn-action-icon inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] disabled:opacity-50 cursor-pointer"
          >
            <Printer size={16} aria-hidden="true" />
            <span className="max-sm:sr-only">Cetak</span>
          </button>
          <button
            type="button"
            onClick={openAddSiswa}
            className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
          >
            <UserPlus size={16} aria-hidden="true" />
            <span className="max-sm:sr-only">Tambah Siswa</span>
          </button>
        </div>
      </div>

      <div className="print-only text-[var(--text)]">
        <PrintKop
          profil={profil}
          title="Daftar Hadir Siswa"
          subtitle={`Kelas ${kelas} — ${formatTanggalIndo(tanggal)}`}
        />
        <DocIdentity
          rows={[
            { label: 'Mata Pelajaran', value: user.mapel && user.mapel !== '-' ? user.mapel : '-' },
            { label: 'Kelas / Rombel', value: kelas },
            { label: 'Hari / Tanggal', value: formatTanggalIndo(tanggal) },
            { label: 'Jam Pelajaran', value: jamKe },
            { label: 'Nama Guru', value: user.nama },
          ]}
        />
        <table className="mt-4 w-full border-collapse text-[10px]">
          <thead>
            <tr>
              {['No', 'NIS', 'Nama Siswa', 'L/P', 'H', 'S', 'I', 'A', 'Keterangan'].map((head) => (
                <th key={head} className="-normal text-[13px]">
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {students.length === 0 ? (
              <tr>
                <td colSpan={9} className="border border-black px-2 py-3 text-center">
                  Belum ada data siswa.
                </td>
              </tr>
            ) : (
              students.map((s, idx) => {
                const status = statuses[s.id]?.status ?? 'H';
                return (
                  <tr key={s.id}>
                    <td className="border border-black px-1.5 py-1 text-center">{idx + 1}</td>
                    <td className="border border-black px-1.5 py-1">{s.nis}</td>
                    <td className="border border-black px-1.5 py-1">{s.nama}</td>
                    <td className="border border-black px-1.5 py-1 text-center">{s.jk}</td>
                    {(['H', 'S', 'I', 'A'] as const).map((code) => (
                      <td key={code} className="-normal text-[13px]">
                        {status === code ? '✓' : ''}
                      </td>
                    ))}
                    <td className="border border-black px-1.5 py-1">{statuses[s.id]?.catatan ?? ''}</td>
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={4} className="border border-black px-1.5 py-1 text-right font-normal">
                Jumlah
              </td>
              <td className="-normal text-[13px]">{presensiStats.hadir}</td>
              <td className="-normal text-[13px]">{presensiStats.sakit}</td>
              <td className="-normal text-[13px]">{presensiStats.izin}</td>
              <td className="-normal text-[13px]">{presensiStats.alpa}</td>
              <td className="-normal text-[13px]">
                Total {presensiStats.total} siswa
              </td>
            </tr>
          </tfoot>
        </table>
        <PrintSignature profil={profil} user={user} />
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
        {activeTab === 'riwayat' ? (
          <search className="relative mb-3 w-full sm:w-64">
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
              className="w-full min-h-[38px] rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] pl-9 pr-3 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
            />
          </search>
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
            disabled={saveMut.isPending || students.length === 0}
            onClick={() => saveMut.mutate()}
            className="btn-action inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[20px] bg-[var(--primary)] px-6 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-50 cursor-pointer max-sm:w-full"
          >
            <span>
              {saveMut.isPending
                ? 'Menyimpan...'
                : editingId !== null
                  ? 'Perbarui Presensi'
                  : 'Simpan Presensi Kelas'}
            </span>
          </button>
        </div>
          </div>
        ) : (
          <div id="panel-presensi-riwayat">
            <DataTable
              data={historyQuery.data?.items ?? []}
              columns={cols}
              searchPlaceholder="Cari presensi..."
              searchValue={historySearch}
              onSearchChange={setHistorySearch}
              hideToolbar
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
            <p className="text-sm text-[var(--danger)]">{saveSiswaMut.error.message}</p>
          ) : null}
          <div className="space-y-4">
            <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
              <span className="font-semibold text-[var(--text-muted)] sm:w-44 sm:shrink-0">NIS</span>
              <input
                placeholder="Contoh: 2026011"
                value={siswaForm.nis}
                onChange={(e) => setSiswaForm({ ...siswaForm, nis: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
              <span className="font-semibold text-[var(--text-muted)] sm:w-44 sm:shrink-0">Nama Lengkap Siswa *</span>
              <input
                required
                placeholder="Nama lengkap siswa"
                value={siswaForm.nama}
                onChange={(e) => setSiswaForm({ ...siswaForm, nama: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
              <span className="font-semibold text-[var(--text-muted)] sm:w-44 sm:shrink-0">L/P</span>
              <select
                value={siswaForm.jk}
                onChange={(e) => setSiswaForm({ ...siswaForm, jk: e.target.value as 'L' | 'P' })}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
              >
                <option value="L">Laki-laki (L)</option>
                <option value="P">Perempuan (P)</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSiswaModalOpen(false)}
              className="min-h-[46px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saveSiswaMut.isPending}
              className="min-h-[46px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              {saveSiswaMut.isPending ? 'Menyimpan...' : 'Simpan Siswa'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

const EMPTY_BAHAN_DATA = {
  alokasi: '',
  tujuan: '',
  uraian: '',
  rangkuman: '',
  sumber: '',
};

function emptyBahanForm(kelas: string) {
  return {
    kelas,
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
  const kelasOptions = useKelasOptions();
  const { profil } = useLembagaProfil();
  const query = useQuery({ queryKey: ['bahan-ajar'], queryFn: () => api.listBahanAjar() });

  const [kelasFilter, setKelasFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [printItem, setPrintItem] = useState<BahanAjarItem | null>(null);
  const [form, setForm] = useState(() => emptyBahanForm(kelasOptions[0] ?? (KELAS_OPTIONS[0] as string)));

  useEffect(() => {
    if (!printItem) return;
    const timer = window.setTimeout(() => {
      window.print();
      setPrintItem(null);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [printItem]);

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyBahanForm(kelasOptions[0] ?? KELAS_OPTIONS[0]));
    setModalOpen(true);
  };

  const openEdit = (r: BahanAjarItem) => {
    setEditingId(r.id);
    setForm({
      kelas: r.kelas,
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
    });
    setModalOpen(true);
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
  const kelasList = useMemo(
    () => Array.from(new Set(items.map((item) => item.kelas))).sort((a, b) => a.localeCompare(b)),
    [items],
  );

  const setData = (key: keyof typeof EMPTY_BAHAN_DATA, value: string) =>
    setForm((prev) => ({ ...prev, data: { ...prev.data, [key]: value } }));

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
          >
            <button
              type="button"
              onClick={() => openEdit(row.original)}
              aria-label={`Edit bahan ajar ${row.original.judul}`}
              title="Edit bahan ajar"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              <PencilSimple size={14} />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintItem(row.original)}
              aria-label={`Cetak bahan ajar ${row.original.judul}`}
              title="Cetak bahan ajar"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              <Printer size={14} />
              <span>Cetak</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const yakin = await confirm({
                  title: 'Hapus bahan ajar?',
                  description: `Bahan ajar "${row.original.judul}" akan dihapus.`,
                });
                if (yakin) delMut.mutate(row.original.id);
              }}
              aria-label={`Hapus bahan ajar ${row.original.judul}`}
              title="Hapus bahan ajar"
              disabled={delMut.isPending}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--danger)]/40 px-2.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
            >
              {delMut.isPending && delMut.variables === row.original.id ? (
                <CircleNotch size={14} weight="bold" className="animate-spin" aria-hidden="true" />
              ) : (
                <Trash size={14} aria-hidden="true" />
              )}
              <span>Hapus</span>
            </button>
          </TableRowActions>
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

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-start">
        <div className="flex flex-wrap items-center gap-2">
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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAdd}
            className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span className="max-sm:sr-only">Tambah Bahan Ajar</span>
          </button>
        </div>
      </div>

      <section className="no-print rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]">
        <DataTable
          title="Daftar Bahan Ajar Saya"
          data={filtered}
          columns={cols}
          searchPlaceholder="Cari bahan ajar..."
          emptyMessage="Belum ada bahan ajar."
        />
      </section>

      {printItem ? <BahanAjarDocument item={printItem} profil={profil} user={user} /> : null}

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId !== null ? 'Edit Bahan Ajar / Media' : 'Tambah Bahan Ajar / Media'}
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            saveMut.mutate();
          }}
          className="space-y-5"
        >
          {saveMut.error ? <p className="text-sm text-[var(--danger)]">{saveMut.error.message}</p> : null}

          <fieldset className="space-y-3">
            <legend className="mb-1 text-[13px] font-normal text-[var(--text-muted)]">
              Identitas Dokumen
            </legend>
            <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
              <span className="font-semibold text-[var(--text-muted)] sm:w-44 sm:shrink-0">Kelas / Rombel *</span>
              <select
                value={form.kelas}
                onChange={(e) => setForm({ ...form, kelas: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
              >
                {withCurrentOption(kelasOptions, form.kelas).map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
              <span className="font-semibold text-[var(--text-muted)] sm:w-44 sm:shrink-0">Jenis Bahan Ajar *</span>
              <select
                value={form.jenis}
                onChange={(e) => setForm({ ...form, jenis: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
              >
                {JENIS_BAHAN_OPTIONS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
              <span className="font-semibold text-[var(--text-muted)] sm:w-44 sm:shrink-0">Judul Materi / Bab *</span>
              <input
                required
                placeholder="Contoh: Bab 3 - Jaringan Komputer"
                value={form.judul}
                onChange={(e) => setForm({ ...form, judul: e.target.value })}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
              <span className="font-semibold text-[var(--text-muted)] sm:w-44 sm:shrink-0">Alokasi Waktu</span>
              <input
                placeholder="Contoh: 2 x 40 menit"
                value={form.data.alokasi}
                onChange={(e) => setData('alokasi', e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
              />
            </label>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-1 text-[13px] font-normal text-[var(--text-muted)]">
              Isi Bahan Ajar
            </legend>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Tujuan Pembelajaran</span>
              <textarea
                rows={2}
                placeholder="Tujuan yang ingin dicapai pada materi ini"
                value={form.data.tujuan}
                onChange={(e) => setData('tujuan', e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Uraian Materi</span>
              <textarea
                rows={6}
                placeholder="Uraian materi pembelajaran, boleh berupa poin per baris"
                value={form.data.uraian}
                onChange={(e) => setData('uraian', e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Rangkuman</span>
              <textarea
                rows={2}
                placeholder="Ringkasan materi"
                value={form.data.rangkuman}
                onChange={(e) => setData('rangkuman', e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Sumber Belajar</span>
              <textarea
                rows={2}
                placeholder="Buku halaman, modul, video, atau referensi lain"
                value={form.data.sumber}
                onChange={(e) => setData('sumber', e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
              />
            </label>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-1 text-[13px] font-normal text-[var(--text-muted)]">
              Pelengkap
            </legend>
            <div className="flex flex-col gap-1 text-xs sm:flex-row sm:items-start sm:gap-4">
              <label htmlFor="bahan-tautan" className="font-semibold text-[var(--text-muted)] sm:w-44 sm:pt-2.5 sm:shrink-0">
                Tautan / File Bahan Ajar
              </label>
              <div className="sm:flex-1">
                <FileUploadField
                  id="bahan-tautan"
                  kind="dokumen"
                  value={form.tautan}
                  onChange={(url) => setForm({ ...form, tautan: url })}
                  placeholder="https://drive.google.com/... atau unggah PDF/PPT/Word"
                  inputClassName="min-w-[180px] flex-1 min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
                />
              </div>
            </div>
            <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
              <span className="font-semibold text-[var(--text-muted)] sm:w-44 sm:shrink-0">Keterangan</span>
              <input
                placeholder="Halaman buku / catatan penggunaan"
                value={form.keterangan}
                onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
              />
            </label>
          </fieldset>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[46px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saveMut.isPending}
              className="min-h-[46px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              {saveMut.isPending ? 'Menyimpan...' : 'Simpan Bahan Ajar'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

const EMPTY_LKPD_DATA = {
  alokasi: '',
  tujuan: '',
  alatBahan: '',
  langkahKerja: '',
  pertanyaan: '',
  kesimpulan: '',
};

function emptyLkpdForm(kelas: string) {
  return {
    kelas,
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
  const kelasOptions = useKelasOptions();
  const { profil } = useLembagaProfil();
  const query = useQuery({ queryKey: ['lkpd'], queryFn: () => api.listLkpd() });

  const [kelasFilter, setKelasFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [printItem, setPrintItem] = useState<LkpdItem | null>(null);
  const [form, setForm] = useState(() => emptyLkpdForm(kelasOptions[0] ?? (KELAS_OPTIONS[0] as string)));

  useEffect(() => {
    if (!printItem) return;
    const timer = window.setTimeout(() => {
      window.print();
      setPrintItem(null);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [printItem]);

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyLkpdForm(kelasOptions[0] ?? KELAS_OPTIONS[0]));
    setModalOpen(true);
  };

  const openEdit = (r: LkpdItem) => {
    setEditingId(r.id);
    setForm({
      kelas: r.kelas,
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
    });
    setModalOpen(true);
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
  const kelasList = useMemo(
    () => Array.from(new Set(items.map((item) => item.kelas))).sort((a, b) => a.localeCompare(b)),
    [items],
  );

  const setData = (key: keyof typeof EMPTY_LKPD_DATA, value: string) =>
    setForm((prev) => ({ ...prev, data: { ...prev.data, [key]: value } }));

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
          >
            <button
              type="button"
              onClick={() => openEdit(row.original)}
              aria-label={`Edit LKPD ${row.original.judul}`}
              title="Edit LKPD"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              <PencilSimple size={14} />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintItem(row.original)}
              aria-label={`Cetak LKPD ${row.original.judul}`}
              title="Cetak LKPD"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              <Printer size={14} />
              <span>Cetak</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const yakin = await confirm({
                  title: 'Hapus LKPD?',
                  description: `LKPD "${row.original.judul}" akan dihapus.`,
                });
                if (yakin) delMut.mutate(row.original.id);
              }}
              aria-label={`Hapus LKPD ${row.original.judul}`}
              title="Hapus LKPD"
              disabled={delMut.isPending}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--danger)]/40 px-2.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
            >
              {delMut.isPending && delMut.variables === row.original.id ? (
                <CircleNotch size={14} weight="bold" className="animate-spin" aria-hidden="true" />
              ) : (
                <Trash size={14} aria-hidden="true" />
              )}
              <span>Hapus</span>
            </button>
          </TableRowActions>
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

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-start">
        <div className="flex flex-wrap items-center gap-2">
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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAdd}
            className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span className="max-sm:sr-only">Tambah LKPD</span>
          </button>
        </div>
      </div>

      <section className="no-print rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]">
        <DataTable
          title="Daftar LKPD Saya"
          data={filtered}
          columns={cols}
          searchPlaceholder="Cari LKPD..."
          emptyMessage="Belum ada LKPD."
        />
      </section>

      {printItem ? <LkpdDocument item={printItem} profil={profil} user={user} /> : null}

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId !== null ? 'Edit Dokumen LKPD' : 'Tambah Dokumen LKPD'}
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            saveMut.mutate();
          }}
          className="space-y-5"
        >
          {saveMut.error ? <p className="text-sm text-[var(--danger)]">{saveMut.error.message}</p> : null}

          <fieldset className="space-y-3">
            <legend className="mb-1 text-[13px] font-normal text-[var(--text-muted)]">
              Identitas Dokumen
            </legend>
            <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
              <span className="font-semibold text-[var(--text-muted)] sm:w-44 sm:shrink-0">Kelas / Rombel *</span>
              <select
                value={form.kelas}
                onChange={(e) => setForm({ ...form, kelas: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
              >
                {withCurrentOption(kelasOptions, form.kelas).map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
              <span className="font-semibold text-[var(--text-muted)] sm:w-44 sm:shrink-0">Jenis LKPD *</span>
              <select
                value={form.jenis}
                onChange={(e) => setForm({ ...form, jenis: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
              >
                {JENIS_LKPD_OPTIONS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
              <span className="font-semibold text-[var(--text-muted)] sm:w-44 sm:shrink-0">Judul LKPD / Aktivitas *</span>
              <input
                required
                placeholder="Contoh: LKPD 02 - Praktik Spreadsheet"
                value={form.judul}
                onChange={(e) => setForm({ ...form, judul: e.target.value })}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
              <span className="font-semibold text-[var(--text-muted)] sm:w-44 sm:shrink-0">Alokasi Waktu</span>
              <input
                placeholder="Contoh: 2 x 40 menit"
                value={form.data.alokasi}
                onChange={(e) => setData('alokasi', e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
              />
            </label>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-1 text-[13px] font-normal text-[var(--text-muted)]">
              Isi LKPD
            </legend>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Tujuan Pembelajaran</span>
              <textarea
                rows={2}
                placeholder="Tujuan yang ingin dicapai melalui LKPD ini"
                value={form.data.tujuan}
                onChange={(e) => setData('tujuan', e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Alat dan Bahan</span>
              <textarea
                rows={2}
                placeholder="Alat, bahan, atau media yang dibutuhkan"
                value={form.data.alatBahan}
                onChange={(e) => setData('alatBahan', e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Langkah Kerja</span>
              <textarea
                rows={5}
                placeholder={'1. ...\n2. ...\n3. ...'}
                value={form.data.langkahKerja}
                onChange={(e) => setData('langkahKerja', e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Pertanyaan / Tugas</span>
              <textarea
                rows={4}
                placeholder="Pertanyaan diskusi atau tugas yang dikerjakan siswa"
                value={form.data.pertanyaan}
                onChange={(e) => setData('pertanyaan', e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Kesimpulan</span>
              <textarea
                rows={2}
                placeholder="Kesimpulan atau penguatan konsep"
                value={form.data.kesimpulan}
                onChange={(e) => setData('kesimpulan', e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
              />
            </label>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-1 text-[13px] font-normal text-[var(--text-muted)]">
              Pelengkap
            </legend>
            <div className="flex flex-col gap-1 text-xs sm:flex-row sm:items-start sm:gap-4">
              <label htmlFor="lkpd-tautan" className="font-semibold text-[var(--text-muted)] sm:w-44 sm:pt-2.5 sm:shrink-0">
                Tautan / File LKPD
              </label>
              <div className="sm:flex-1">
                <FileUploadField
                  id="lkpd-tautan"
                  kind="dokumen"
                  value={form.tautan}
                  onChange={(url) => setForm({ ...form, tautan: url })}
                  placeholder="https://drive.google.com/... atau unggah PDF/Word"
                  inputClassName="min-w-[180px] flex-1 min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
                />
              </div>
            </div>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Deskripsi / Petunjuk Kerja Siswa</span>
              <textarea
                rows={2}
                placeholder="Ringkasan aktivitas atau instruksi pengerjaan LKPD"
                value={form.deskripsi}
                onChange={(e) => setForm({ ...form, deskripsi: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
              />
            </label>
          </fieldset>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[46px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saveMut.isPending}
              className="min-h-[46px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              {saveMut.isPending ? 'Menyimpan...' : 'Simpan LKPD'}
            </button>
          </div>
        </form>
      </ModalDialog>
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
              {passMut.isPending ? 'Menyimpan...' : 'Simpan Password Baru'}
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

