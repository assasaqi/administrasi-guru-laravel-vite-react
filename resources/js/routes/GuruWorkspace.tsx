import {
  HARI_OPTIONS,
  KELAS_OPTIONS,
  parseJamSlots,
  STATUS_KBM_OPTIONS,
  type JadwalItem,
  type JurnalItem,
  type UserSession,
} from '@madrasah/shared';
import {
  BookOpen,
  CalendarBlank,
  CalendarCheck,
  CircleNotch,
  ClipboardText,
  Eye,
  GraduationCap,
  ListBullets,
  MagnifyingGlass,
  NotePencil,
  PencilSimple,
  Plus,
  Printer,
  Trash,
  UsersThree,
} from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useConfirm } from '../components/ConfirmDialog';
import { DataTable } from '../components/DataTable';
import { DatePickerInput } from '../components/DatePickerInput';
import { DocPreviewModal } from '../components/DocPreviewModal';
import { RichDocContent, RichTextField } from '../components/DocRichEditor';
import { ModalDialog } from '../components/ModalDialog';
import { extractPlainText } from '../lib/docTextFormat';
import { TableRowActions } from '../components/TableRowActions';
import { PeriodeFilterSelects, PrintKop, PrintSignature } from '../components/PerangkatShared';
import { DocIdentity } from '../components/PelaksanaanShared';
import {
  BahanAjarView,
  LkpdView,
  PresensiSiswaView,
  SettingsView,
} from '../components/PelaksanaanModules';
import {
  DokumenModuleView,
  KalenderView,
  RpeView,
} from '../components/PerencanaanModules';
import { PenilaianNilaiView } from '../components/PenilaianNilaiView';
import { CpAtpView, KktpView, ModulAjarView } from '../components/PerangkatModules';
import { ProfilGuruView } from '../components/ProfilGuruView';
import { ProgramView } from '../components/ProgramModules';
import { WaliKelasView } from '../components/WaliKelasView';
import { api } from '../lib/api';
import { useJadwalGuru, useKelasOptions, useLembagaProfil, usePeriodeFilter, withCurrentOption } from '../lib/useLembagaData';
import { useQueryTab } from '../lib/useQueryTab';
import { JadwalMingguan } from '../components/JadwalMingguan';

export type GuruPageId =
  | 'home'
  | 'profil'
  | 'kalender'
  | 'rpe'
  | 'prota'
  | 'prosem'
  | 'atp'
  | 'modul'
  | 'kktp'
  | 'jadwal'
  | 'jurnal'
  | 'presensi'
  | 'bahan'
  | 'lkpd'
  | 'kisi_soal'
  | 'daftar_nilai'
  | 'analisis_penilaian'
  | 'remedial_pengayaan'
  | 'bimbingan_rdm'
  | 'wali_kelas'
  | 'settings';

function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

/** Ubah kunci bulan "YYYY-MM" menjadi "Desember 2026". */
function bulanLabel(key: string): string {
  const [year, month] = key.split('-').map(Number);
  if (!year || !month) return key;
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  );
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

function BerandaView({ user }: { user: UserSession }) {
  const navigate = useNavigate();
  const dashQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.dashboard(),
  });

  const counts = dashQuery.data?.counts;
  const recent = dashQuery.data?.recentJurnal ?? [];

  const jumpCards: {
    label: string;
    val: number;
    page: GuruPageId;
    icon: typeof CalendarBlank;
    iconTone: string;
  }[] = [
    {
      label: 'Jadwal Mengajar',
      val: counts?.jadwal ?? 0,
      page: 'jadwal',
      icon: CalendarCheck,
      iconTone: 'bg-sky-100 text-sky-700',
    },
    {
      label: 'Jurnal Mengajar',
      val: counts?.jurnal ?? 0,
      page: 'jurnal',
      icon: NotePencil,
      iconTone: 'bg-amber-100 text-amber-700',
    },
    {
      label: 'Rekap Presensi',
      val: counts?.presensi ?? 0,
      page: 'presensi',
      icon: UsersThree,
      iconTone: 'bg-emerald-100 text-emerald-700',
    },
    {
      label: 'Bahan Ajar',
      val: counts?.bahan ?? 0,
      page: 'bahan',
      icon: BookOpen,
      iconTone: 'bg-violet-100 text-violet-700',
    },
    {
      label: 'Dokumen LKPD',
      val: counts?.lkpd ?? 0,
      page: 'lkpd',
      icon: ClipboardText,
      iconTone: 'bg-fuchsia-100 text-fuchsia-700',
    },
    ...((user.kelasBinaan?.length ?? 0) > 0
      ? [
          {
            label: 'Kelas Binaan (Wali Kelas)',
            val: user.kelasBinaan?.length ?? 0,
            page: 'wali_kelas' as GuruPageId,
            icon: GraduationCap,
            iconTone: 'bg-rose-100 text-rose-700',
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[13px] font-medium">Selamat datang, {user.nama}</h1>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        {jumpCards.map((card) => {
          const CardIcon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => void navigate({ to: '/', search: { page: card.page } })}
              className="relative flex min-w-0 flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-2 text-left shadow-[var(--shadow)] transition-colors hover:border-[var(--primary)] cursor-pointer sm:rounded-2xl sm:p-4"
            >
              <span
                className={`absolute right-2 top-2 inline-flex h-6 w-6 items-center justify-center rounded-lg ring-1 ring-black/5 sm:right-3 sm:top-3 sm:h-7 sm:w-7 ${card.iconTone}`}
                aria-hidden="true"
              >
                <CardIcon size={14} weight="duotone" />
              </span>
              <span className="min-w-0 pr-7 sm:pr-8">
                <span className="block text-[9px] leading-tight text-[var(--text-muted)] sm:text-xs">
                  {card.label}
                </span>
                <span className="mt-0.5 block text-base font-semibold text-[var(--primary)] sm:mt-1 sm:text-2xl">
                  {card.val}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-3">
        <h2 className="text-base font-semibold">Aktivitas Jurnal Mengajar Terakhir</h2>

        <div
          tabIndex={0}
          role="region"
          aria-label="Aktivitas Jurnal Mengajar Terakhir"
          data-empty={recent.length === 0 ? '' : undefined}
          className="table-wrapper rounded-xl border border-[var(--border-subtle)]"
        >
          <table className="text-left text-[10px] sm:text-xs">
            <thead className="bg-[var(--surface-muted)] text-[13px] font-normal uppercase text-[var(--text-muted)] sm:text-xs">
              <tr>
                <th scope="col" className="border-b border-r border-[var(--border-subtle)] px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2.5">Tanggal</th>
                <th scope="col" className="border-b border-r border-[var(--border-subtle)] px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2.5">Kelas</th>
                <th scope="col" className="min-w-[8.5rem] border-b border-r border-[var(--border-subtle)] px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2.5">Jam</th>
                <th scope="col" className="min-w-[14rem] border-b border-r border-[var(--border-subtle)] px-2 py-1.5 sm:px-3 sm:py-2.5">Materi / TP</th>
                <th scope="col" className="min-w-[9rem] border-b border-[var(--border-subtle)] px-2 py-1.5 sm:px-3 sm:py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {recent.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-5 text-center text-[10px] text-[var(--text-muted)] sm:px-4 sm:py-6 sm:text-xs">
                    Belum ada jurnal mengajar.
                  </td>
                </tr>
              ) : (
                recent.map((r) => (
                  <tr key={r.id} className="group transition-colors hover:bg-[var(--surface-muted)]/70">
                    <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2.5">{r.tanggal}</td>
                    <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2.5">{r.kelas}</td>
                    <td className="min-w-[8.5rem] border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2.5">{r.jamKe}</td>
                    <td className="min-w-[14rem] border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 sm:px-3 sm:py-2.5">
                      <RichDocContent value={r.tujuanPembelajaran} className="doc-rich-table" fallback="-" />
                    </td>
                    <td className="min-w-[9rem] border-b border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 sm:px-3 sm:py-2.5">{r.statusKeterlaksanaan}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

      </section>
    </div>
  );
}

const JADWAL_VIEW_VALUES = ['daftar', 'kalender'] as const;

function JadwalGuruView({ user }: { user: UserSession }) {
  const { profil, isLoaded, tahun, setTahun, semester, setSemester, tahunOptions } = usePeriodeFilter();
  const jadwalQuery = useQuery({
    queryKey: ['jadwal', tahun, semester],
    queryFn: () => api.listJadwal({ tahunPelajaran: tahun, semester }),
    enabled: isLoaded,
  });
  const [view, setView] = useQueryTab('jadwal_tab', 'daftar', JADWAL_VIEW_VALUES);
  const [search, setSearch] = useState('');
  const [kelasFilter, setKelasFilter] = useState('');

  const items = useMemo(() => {
    const dayOrder = new Map<string, number>(HARI_OPTIONS.map((day, idx) => [day, idx]));
    return (jadwalQuery.data?.items ?? []).toSorted((a, b) => {
      const dayDiff = (dayOrder.get(a.hari) ?? 99) - (dayOrder.get(b.hari) ?? 99);
      if (dayDiff !== 0) return dayDiff;
      const firstJam = (row: JadwalItem) => parseJamSlots(row.jamKe)[0] ?? 99;
      return firstJam(a) - firstJam(b);
    });
  }, [jadwalQuery.data]);

  const kelasOptions = useMemo(
    () => Array.from(new Set(items.map((item) => item.kelas))).sort((a, b) => a.localeCompare(b)),
    [items],
  );
  const activeKelas = kelasFilter || kelasOptions[0] || '';

  const cols = useMemo<ColumnDef<JadwalItem, unknown>[]>(
    () => [
      { accessorKey: 'hari', header: 'Hari' },
      {
        accessorKey: 'jamKe',
        header: 'Jam Ke-',
        cell: ({ row }) => (
          <span className="inline-block min-w-[8rem] whitespace-nowrap">{row.original.jamKe}</span>
        ),
      },
      { accessorKey: 'kelas', header: 'Kelas' },
      { accessorKey: 'mapel', header: 'Mata Pelajaran' },
      {
        id: 'jumlahJam',
        header: 'Jumlah Jam',
        accessorFn: (row) => parseJamSlots(row.jamKe).length,
        cell: ({ row }) => {
          const jumlah = parseJamSlots(row.original.jamKe).length;
          return <span className="font-semibold">{jumlah} jam</span>;
        },
      },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <div className="no-print">
        <h1 className="text-[13px] font-medium">Jadwal Mengajar Guru</h1>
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

          <div className="segmented" role="group" aria-label="Pilih tampilan jadwal">
            <button
              type="button"
              aria-pressed={view === 'kalender'}
              onClick={() => setView('kalender')}
            >
              <CalendarBlank size={16} aria-hidden="true" />
              <span>Jadwal Mingguan</span>
            </button>
            <button
              type="button"
              aria-pressed={view === 'daftar'}
              onClick={() => setView('daftar')}
            >
              <ListBullets size={16} aria-hidden="true" />
              <span>Daftar Jadwal</span>
            </button>
          </div>

          {view === 'daftar' ? (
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
                placeholder="Cari jadwal..."
                aria-label="Cari jadwal..."
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] pl-9 pr-3 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
              />
            </search>
          ) : null}
        </div>

        <div className="action-row-scroll max-sm:mx-auto">
          {view === 'kalender' && kelasOptions.length > 1 ? (
            <select
              aria-label="Filter kelas"
              value={activeKelas}
              onChange={(e) => setKelasFilter(e.target.value)}
              className="min-h-[46px] rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-4 text-xs font-semibold text-[var(--text)]"
            >
              {kelasOptions.map((kelas) => (
                <option key={kelas} value={kelas}>
                  {kelas}
                </option>
              ))}
            </select>
          ) : null}
          <button
            type="button"
            onClick={() => window.print()}
            disabled={items.length === 0}
            className="btn-action-icon inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] disabled:opacity-50 cursor-pointer"
          >
            <Printer size={16} aria-hidden="true" />
            <span>Cetak</span>
          </button>
        </div>
      </div>

      <div className="print-only text-[var(--text)]">
        <PrintKop profil={profil} title="Jadwal Mengajar Guru" />
        <DocIdentity
          rows={[
            { label: 'Nama Guru', value: user.nama },
            { label: 'Mata Pelajaran', value: user.mapel && user.mapel !== '-' ? user.mapel : '-' },
            {
              label: 'Tahun / Semester',
              value: `${tahun} - Semester ${semester}`,
            },
            { label: 'Jumlah Jadwal', value: `${items.length} baris` },
          ]}
        />
        <table className="mt-4 w-full border-collapse text-[10px]">
          <colgroup className="print-colgroup">
            {['5%', '10%', '15%', '10%', '24%', '11%', '25%'].map((width, index) => (
              <col key={index} style={{ width }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {['No', 'Hari', 'Jam Ke-', 'Kelas', 'Mata Pelajaran', 'Jumlah Jam', 'Keterangan'].map((head) => (
                <th key={head} className="font-normal text-[13px]">
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={7} className="border border-black px-2 py-3 text-center">
                  Belum ada jadwal mengajar tersimpan.
                </td>
              </tr>
            ) : (
              items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="border border-black px-1.5 py-1 text-center">{idx + 1}</td>
                  <td className="border border-black px-1.5 py-1">{item.hari}</td>
                  <td className="border border-black px-1.5 py-1">{item.jamKe}</td>
                  <td className="border border-black px-1.5 py-1 text-center">{item.kelas}</td>
                  <td className="border border-black px-1.5 py-1">{item.mapel}</td>
                  <td className="border border-black px-1.5 py-1 text-center">
                    {parseJamSlots(item.jamKe).length} jam
                  </td>
                  <td className="border border-black px-1.5 py-1">{item.keterangan || '-'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <PrintSignature profil={profil} user={user} />
      </div>

      <section className="no-print rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]">
        <div className="mt-1">
          {view === 'daftar' ? (
            <DataTable
              hideToolbar
              data={items}
              columns={cols}
              searchValue={search}
              onSearchChange={setSearch}
              emptyMessage="Belum ada jadwal mengajar tersimpan."
            />
          ) : (
            <JadwalMingguan items={items} kelasFilter={kelasFilter} />
          )}
        </div>
      </section>
    </div>
  );
}

const JAM_CHIPS = Array.from({ length: 8 }, (_, idx) => ({
  value: `Jam ke-${idx + 1}`,
  short: String(idx + 1),
}));

function JurnalView({ user }: { user: UserSession }) {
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
  const jurnalQuery = useQuery({
    queryKey: ['jurnal', 'mine', tahun, semester],
    queryFn: () => api.listJurnal('mine', { tahunPelajaran: tahun, semester }),
    enabled: isLoaded,
  });

  const [search, setSearch] = useState('');
  const [bulan, setBulan] = useState('');
  useEffect(() => setBulan(''), [tahun, semester]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formErr, setFormErr] = useState('');
  const [delErr, setDelErr] = useState('');
  const [previewItem, setPreviewItem] = useState<JurnalItem | null>(null);
  const [form, setForm] = useState({
    tanggal: todayIso(),
    kelas: KELAS_OPTIONS[0] as string,
    statusKeterlaksanaan: STATUS_KBM_OPTIONS[0] as string,
    jamKe: [] as string[],
    tujuanPembelajaran: '',
    daftarTidakHadir: 'Nihil',
    catatanKhusus: '',
  });

  const openAdd = () => {
    setEditingId(null);
    setFormErr('');
    setDelErr('');
    setForm({
      tanggal: todayIso(),
      kelas: kelasOptions[0] ?? KELAS_OPTIONS[0],
      statusKeterlaksanaan: STATUS_KBM_OPTIONS[0],
      jamKe: [],
      tujuanPembelajaran: '',
      daftarTidakHadir: 'Nihil',
      catatanKhusus: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: JurnalItem) => {
    setEditingId(item.id);
    setFormErr('');
    setDelErr('');
    const jams = item.jamKe
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setForm({
      tanggal: item.tanggal,
      kelas: item.kelas,
      statusKeterlaksanaan: item.statusKeterlaksanaan || STATUS_KBM_OPTIONS[0],
      jamKe: jams,
      tujuanPembelajaran: item.tujuanPembelajaran,
      daftarTidakHadir: item.daftarTidakHadir || 'Nihil',
      catatanKhusus: item.catatanKhusus || '',
    });
    setModalOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        tanggal: form.tanggal,
        mapel: user.mapel || '-',
        kelas: form.kelas,
        jamKe: form.jamKe,
        tujuanPembelajaran: form.tujuanPembelajaran,
        bahanAjar: [],
        bahanAjarLainnya: '',
        lkpd: '',
        tautan: '',
        totalSiswa: 0,
        siswaHadir: 0,
        daftarTidakHadir: form.daftarTidakHadir,
        statusKeterlaksanaan: form.statusKeterlaksanaan,
        catatanKhusus: form.catatanKhusus,
      };
      return editingId !== null ? api.updateJurnal(editingId, payload) : api.createJurnal(payload);
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditingId(null);
      void qc.invalidateQueries({ queryKey: ['jurnal'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      setFormErr(err instanceof Error ? err.message : 'Gagal menyimpan jurnal.');
    },
  });

  const delMut = useMutation({
    mutationFn: (id: number) => api.deleteJurnal(id),
    onSuccess: () => {
      setDelErr('');
      void qc.invalidateQueries({ queryKey: ['jurnal'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      // Bisa jadi data sudah dihapus dari tab/perangkat lain: segarkan daftar.
      setDelErr(err instanceof Error ? err.message : 'Gagal menghapus jurnal.');
      void qc.invalidateQueries({ queryKey: ['jurnal'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const cols = useMemo<ColumnDef<JurnalItem, unknown>[]>(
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
        accessorKey: 'tujuanPembelajaran',
        header: 'Materi / TP',
        cell: ({ row }) => {
          const plain = extractPlainText(row.original.tujuanPembelajaran);
          return (
            <div className="max-w-xs line-clamp-2 text-xs" title={plain || undefined}>
              <RichDocContent
                value={row.original.tujuanPembelajaran}
                className="doc-rich-table"
                fallback="-"
              />
            </div>
          );
        },
      },
      { accessorKey: 'daftarTidakHadir', header: 'Tidak Hadir' },
      { accessorKey: 'statusKeterlaksanaan', header: 'Status' },
      {
        id: 'aksi',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <TableRowActions
            label={`Aksi jurnal ${row.original.tanggal} ${row.original.kelas}`}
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
                    title: 'Hapus jurnal?',
                    description: `Jurnal tanggal ${row.original.tanggal} (${row.original.kelas}) akan dihapus.`,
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
    [delMut],
  );

  const jurnalItems = jurnalQuery.data?.items ?? [];
  const bulanOptions = useMemo(
    () => Array.from(new Set(jurnalItems.map((item) => item.tanggal.slice(0, 7)))).sort().reverse(),
    [jurnalItems],
  );
  const filteredJurnal = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jurnalItems.filter((item) => {
      if (bulan && !item.tanggal.startsWith(bulan)) return false;
      if (!q) return true;
      return [
        item.tanggal,
        item.kelas,
        item.jamKe,
        extractPlainText(item.tujuanPembelajaran),
        item.statusKeterlaksanaan,
        item.daftarTidakHadir,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [jurnalItems, search, bulan]);

  return (
    <div className="space-y-5">
      {/* Tabel jurnal 8 kolom: cetak mendatar agar materi & catatan terbaca. */}
      <style>{'@media print { @page { size: A4 landscape; margin: 10mm; } }'}</style>
      <div className="no-print">
        <h1 className="text-[13px] font-medium">Jurnal Mengajar Harian</h1>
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
              aria-label="Filter bulan"
              value={bulan}
              onChange={(e) => setBulan(e.target.value)}
              className="filter-select min-h-[44px]"
            >
              <option value="">Semua Bulan</option>
              {bulanOptions.map((key) => (
                <option key={key} value={key}>
                  {bulanLabel(key)}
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
              placeholder="Cari tanggal, kelas, atau materi..."
              aria-label="Cari jurnal..."
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] pl-9 pr-3 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
            />
          </search>
        </div>
        <div className="action-row-scroll max-sm:mx-auto">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={filteredJurnal.length === 0}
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
            <span>Tambah Jurnal</span>
          </button>
        </div>
      </div>

      <div className="print-only text-[var(--text)]">
        <PrintKop
          profil={profil}
          title="Jurnal Mengajar Harian"
          subtitle={bulan ? bulanLabel(bulan) : 'Seluruh periode'}
        />
        <DocIdentity
          rows={[
            { label: 'Nama Guru', value: user.nama },
            { label: 'Mata Pelajaran', value: user.mapel && user.mapel !== '-' ? user.mapel : '-' },
            {
              label: 'Tahun / Semester',
              value: `${tahun} — Semester ${semester}`,
            },
            { label: 'Jumlah Catatan', value: `${filteredJurnal.length} pertemuan` },
          ]}
        />
        <table className="mt-4 w-full border-collapse text-[9px]">
          <colgroup className="print-colgroup">
            {['4%', '11%', '8%', '12%', '30%', '10%', '10%', '15%'].map((width, index) => (
              <col key={index} style={{ width }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {['No', 'Tanggal', 'Kelas', 'Jam', 'Materi / TP', 'Tidak Hadir', 'Status', 'Catatan'].map(
                (head) => (
                  <th key={head} className="font-normal text-[13px]">
                    {head}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {filteredJurnal.length === 0 ? (
              <tr>
                <td colSpan={8} className="border border-black px-2 py-3 text-center">
                  Belum ada catatan jurnal.
                </td>
              </tr>
            ) : (
              filteredJurnal.map((item, idx) => (
                <tr key={item.id}>
                  <td className="border border-black px-1 py-1 text-center">{idx + 1}</td>
                  <td className="border border-black px-1 py-1">{formatTanggalIndo(item.tanggal)}</td>
                  <td className="border border-black px-1 py-1 text-center">{item.kelas}</td>
                  <td className="border border-black px-1 py-1">{item.jamKe}</td>
                  <td className="border border-black px-1 py-1">
                    <RichDocContent
                      value={item.tujuanPembelajaran}
                      className="doc-rich-table"
                      fallback="-"
                    />
                  </td>
                  <td className="border border-black px-1 py-1">{item.daftarTidakHadir || 'Nihil'}</td>
                  <td className="border border-black px-1 py-1 text-center">{item.statusKeterlaksanaan}</td>
                  <td className="border border-black px-1 py-1">{item.catatanKhusus || '-'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <PrintSignature profil={profil} user={user} />
      </div>

      {delErr ? (
        <p role="alert" className="no-print text-center text-sm text-[var(--danger)]">
          {delErr}
        </p>
      ) : null}

      <section className="no-print rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]">
        <DataTable
          title="Riwayat Jurnal Mengajar Saya"
          data={filteredJurnal}
          columns={cols}
          hideToolbar
          emptyMessage="Belum ada jurnal harian tersimpan."
        />
      </section>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId !== null ? 'Edit Agenda Harian KBM' : 'Catat Agenda Harian KBM'}
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setFormErr('');
            if (form.jamKe.length === 0) {
              setFormErr('Pilih minimal 1 Jam Pelajaran Ke-.');
              return;
            }
            saveMut.mutate();
          }}
          className="space-y-4"
        >
          {formErr ? (
            <p role="alert" className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
              {formErr}
            </p>
          ) : null}

          <div className="form-grid-2">
            <div className="form-field">
              <label htmlFor="jurnal-modal-tanggal" className="form-label">
                Tanggal *
              </label>
              <DatePickerInput
                id="jurnal-modal-tanggal"
                required
                value={form.tanggal}
                onChange={(val) => setForm({ ...form, tanggal: val })}
              />
            </div>
            <label className="form-field">
              <span className="form-label">Kelas *</span>
              <select
                value={form.kelas}
                onChange={(e) => setForm({ ...form, kelas: e.target.value })}
                className="form-control"
              >
                {withCurrentOption(kelasOptions, form.kelas).map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div
            role="group"
            aria-labelledby="jurnal-jam-label"
            className="form-field"
          >
            <span id="jurnal-jam-label" className="form-label">
              Jam Pelajaran Ke- *
            </span>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {JAM_CHIPS.map((chip) => {
                const checked = form.jamKe.includes(chip.value);
                return (
                  <label
                    key={chip.value}
                    title={chip.value}
                    className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-[10px] border text-sm font-medium transition-colors ${
                      checked
                        ? 'border-[var(--primary)] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-muted)] hover:border-[var(--border)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setForm({ ...form, jamKe: [...form.jamKe, chip.value] });
                        } else {
                          setForm({ ...form, jamKe: form.jamKe.filter((x) => x !== chip.value) });
                        }
                      }}
                      className="sr-only"
                    />
                    <span>{chip.short}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <RichTextField
            label="Materi / TP yang Diajarkan *"
            required
            rows={3}
            placeholder="Kode TP atau ringkasan materi"
            value={form.tujuanPembelajaran}
            onChange={(val) => setForm({ ...form, tujuanPembelajaran: val })}
          />

          <div className="form-grid-2">
            <label className="form-field">
              <span className="form-label">Status Keterlaksanaan *</span>
              <select
                value={form.statusKeterlaksanaan}
                onChange={(e) => setForm({ ...form, statusKeterlaksanaan: e.target.value })}
                className="form-control"
              >
                <option value={STATUS_KBM_OPTIONS[0]}>Terlaksana</option>
                <option value={STATUS_KBM_OPTIONS[1]}>Sebagian</option>
                <option value={STATUS_KBM_OPTIONS[2]}>Tertunda</option>
              </select>
            </label>
            <label className="form-field">
              <span className="form-label">Siswa Tidak Hadir *</span>
              <input
                required
                placeholder="Contoh: Ahmad (S), atau Nihil"
                value={form.daftarTidakHadir}
                onChange={(e) => setForm({ ...form, daftarTidakHadir: e.target.value })}
                className="form-control"
              />
            </label>
          </div>

          <label className="form-field">
            <span className="form-label">Catatan Kendala</span>
            <input
              placeholder="Opsional: kendala / tindak lanjut"
              value={form.catatanKhusus}
              onChange={(e) => setForm({ ...form, catatanKhusus: e.target.value })}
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
        title={previewItem ? `Jurnal Mengajar — ${previewItem.kelas}` : 'Detail Jurnal Mengajar'}
        subtitle={
          previewItem
            ? `${previewItem.tanggal} · Jam ${previewItem.jamKe || '-'} · ${tahun} Semester ${semester}`
            : undefined
        }
        sections={
          previewItem
            ? [
                {
                  fields: [
                    {
                      label: 'Materi / Tujuan Pembelajaran',
                      value: previewItem.tujuanPembelajaran,
                      rich: true,
                    },
                    { label: 'Siswa Tidak Hadir', value: previewItem.daftarTidakHadir || 'Nihil' },
                    { label: 'Catatan Kendala', value: previewItem.catatanKhusus || '-' },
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

export function GuruWorkspace({
  user,
  page,
  onLogout,
}: {
  user: UserSession;
  page: GuruPageId;
  onLogout: () => void;
}) {
  switch (page) {
    case 'kalender':
      return <KalenderView canManage user={user} />;
    case 'rpe':
      return <RpeView user={user} />;
    case 'prota':
      return <ProgramView key="prota" jenis="prota" user={user} />;
    case 'prosem':
      return <ProgramView key="prosem" jenis="prosem" user={user} />;
    case 'atp':
      return <CpAtpView key="atp" user={user} />;
    case 'modul':
      return <ModulAjarView key="modul" user={user} />;
    case 'kktp':
      return <KktpView key="kktp" user={user} />;
    case 'jadwal':
      return <JadwalGuruView user={user} />;
    case 'jurnal':
      return <JurnalView user={user} />;
    case 'presensi':
      return <PresensiSiswaView user={user} />;
    case 'bahan':
      return <BahanAjarView user={user} />;
    case 'lkpd':
      return <LkpdView user={user} />;
    case 'daftar_nilai':
    case 'analisis_penilaian':
    case 'remedial_pengayaan':
      return <PenilaianNilaiView key={page} mode={page} user={user} />;
    case 'kisi_soal':
    case 'bimbingan_rdm':
      return <DokumenModuleView key={page} mode="penilaian" docKey={page} user={user} />;
    case 'wali_kelas':
      return <WaliKelasView user={user} />;
    case 'settings':
      return <SettingsView user={user} onLogout={onLogout} />;
    case 'profil':
      return <ProfilGuruView user={user} />;
    case 'home':
    default:
      return <BerandaView user={user} />;
  }
}

