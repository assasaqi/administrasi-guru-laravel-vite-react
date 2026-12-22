import {
  WALI_KELAS_KATEGORI_OPTIONS,
  waliKelasCatatanSchema,
  type UserSession,
  type WaliKelasCatatanItem,
  type WaliKelasSiswaRekap,
} from '@madrasah/shared';
import {
  CalendarCheck,
  CircleNotch,
  ClipboardText,
  Eye,
  FileXls,
  MagnifyingGlass,
  NotePencil,
  PencilSimple,
  Plus,
  Printer,
  Trash,
  TrendUp,
  UsersThree,
} from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { downloadCsv } from '../lib/csv';
import { extractPlainText } from '../lib/docTextFormat';
import { useLembagaProfil } from '../lib/useLembagaData';
import { useQueryTab } from '../lib/useQueryTab';
import { useConfirm } from './ConfirmDialog';
import { DatePickerInput } from './DatePickerInput';
import { DocPreviewModal } from './DocPreviewModal';
import { RichDocContent, RichTextField } from './DocRichEditor';
import { ModalDialog } from './ModalDialog';
import { DocIdentity } from './PelaksanaanShared';
import { PrintKop, PrintSignature } from './PerangkatShared';
import { TableRowActions } from './TableRowActions';

const WALI_TAB_VALUES = ['ringkasan', 'presensi', 'nilai', 'catatan'] as const;
type WaliTab = (typeof WALI_TAB_VALUES)[number];

function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function formatTanggalIndo(iso: string): string {
  const value = (iso || '').slice(0, 10);
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso || '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function persenText(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
}

interface CatatanFormState {
  tanggal: string;
  siswaId: number | null;
  kategori: string;
  catatan: string;
  tindakLanjut: string;
}

function emptyCatatanForm(): CatatanFormState {
  return {
    tanggal: todayIso(),
    siswaId: null,
    kategori: WALI_KELAS_KATEGORI_OPTIONS[0],
    catatan: '',
    tindakLanjut: '',
  };
}

export function WaliKelasView({ user }: { user: UserSession }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { profil, tahunPelajaranAktif, semesterAktif } = useLembagaProfil();

  const [tab, setTab] = useQueryTab<WaliTab>('wali_tab', 'ringkasan', WALI_TAB_VALUES);
  const [selectedKelas, setSelectedKelas] = useState('');
  const [siswaSearch, setSiswaSearch] = useState('');
  const [catatanSearch, setCatatanSearch] = useState('');
  const [catatanKategori, setCatatanKategori] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [previewCatatan, setPreviewCatatan] = useState<WaliKelasCatatanItem | null>(null);
  const [form, setForm] = useState<CatatanFormState>(emptyCatatanForm);
  const [formErr, setFormErr] = useState('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const kelasQuery = useQuery({
    queryKey: ['wali-kelas', 'kelas'],
    queryFn: () => api.listWaliKelasKelas(),
    retry: false,
  });

  const kelasItems = useMemo(() => kelasQuery.data?.items ?? [], [kelasQuery.data]);
  const activeKelas = useMemo(() => {
    if (selectedKelas && kelasItems.some((k) => k.nama === selectedKelas)) return selectedKelas;
    return kelasItems[0]?.nama ?? '';
  }, [kelasItems, selectedKelas]);

  // Wali kelas hanya mengikuti tahun pelajaran & semester aktif yang diatur admin.
  const effectiveTahun = tahunPelajaranAktif;
  const effectiveSemester: 'Ganjil' | 'Genap' = semesterAktif;

  const rekapQuery = useQuery({
    queryKey: ['wali-kelas', 'rekap', activeKelas, effectiveTahun, effectiveSemester],
    queryFn: () =>
      api.getWaliKelasRekap({
        kelas: activeKelas,
        semester: effectiveSemester,
        tahunPelajaran: effectiveTahun,
      }),
    enabled: activeKelas !== '',
    retry: false,
  });

  const rekap = rekapQuery.data;

  const siswaList = useMemo(() => rekap?.siswa ?? [], [rekap]);
  const meetings = useMemo(() => rekap?.meetings ?? [], [rekap]);
  const assessments = useMemo(() => rekap?.assessments ?? [], [rekap]);
  const perMapel = useMemo(() => rekap?.perMapel ?? [], [rekap]);
  const catatanList = useMemo(() => rekap?.catatan ?? [], [rekap]);

  const filteredSiswa = useMemo(() => {
    const q = siswaSearch.trim().toLowerCase();
    if (!q) return siswaList;
    return siswaList.filter((s) =>
      [s.nis, s.nisn, s.nama].join(' ').toLowerCase().includes(q),
    );
  }, [siswaList, siswaSearch]);

  const filteredCatatan = useMemo(() => {
    const q = catatanSearch.trim().toLowerCase();
    return catatanList.filter((item) => {
      if (catatanKategori && item.kategori !== catatanKategori) return false;
      if (!q) return true;
      return [
        item.tanggal,
        item.namaSiswa,
        item.nis,
        item.kategori,
        extractPlainText(item.catatan),
        item.tindakLanjut,
        item.namaGuru,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [catatanList, catatanSearch, catatanKategori]);

  const saveMut = useMutation({
    mutationFn: () => {
      const parsed = waliKelasCatatanSchema.safeParse({
        kelas: activeKelas,
        tanggal: form.tanggal,
        siswaId: form.siswaId,
        kategori: form.kategori,
        catatan: form.catatan,
        tindakLanjut: form.tindakLanjut,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Data catatan belum lengkap.');
      }
      return editingId !== null
        ? api.updateWaliKelasCatatan(editingId, parsed.data)
        : api.createWaliKelasCatatan(parsed.data);
    },
    onSuccess: (res) => {
      setModalOpen(false);
      setEditingId(null);
      setFormErr('');
      setNotice({
        type: 'ok',
        text: res.message || 'Catatan bimbingan berhasil disimpan.',
      });
      void qc.invalidateQueries({ queryKey: ['wali-kelas', 'rekap'] });
    },
    onError: (err) => {
      setFormErr(err instanceof Error ? err.message : 'Gagal menyimpan catatan bimbingan.');
    },
  });

  const delMut = useMutation({
    mutationFn: (id: number) => api.deleteWaliKelasCatatan(id),
    onSuccess: (res) => {
      setNotice({
        type: 'ok',
        text: res.message || 'Catatan bimbingan berhasil dihapus.',
      });
      void qc.invalidateQueries({ queryKey: ['wali-kelas', 'rekap'] });
    },
    onError: (err) => {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus catatan bimbingan.',
      });
      void qc.invalidateQueries({ queryKey: ['wali-kelas', 'rekap'] });
    },
  });

  const openAddCatatan = () => {
    setEditingId(null);
    setForm(emptyCatatanForm());
    setFormErr('');
    setNotice(null);
    setModalOpen(true);
  };

  const openEditCatatan = (item: WaliKelasCatatanItem) => {
    setEditingId(item.id);
    setForm({
      tanggal: (item.tanggal || todayIso()).slice(0, 10),
      siswaId: item.siswaId,
      kategori: WALI_KELAS_KATEGORI_OPTIONS.includes(item.kategori as (typeof WALI_KELAS_KATEGORI_OPTIONS)[number])
        ? item.kategori
        : WALI_KELAS_KATEGORI_OPTIONS[0],
      catatan: item.catatan,
      tindakLanjut: item.tindakLanjut,
    });
    setFormErr('');
    setNotice(null);
    setModalOpen(true);
  };

  const handleExportCsv = () => {
    if (!rekap) return;
    const kelasSlug = rekap.kelas.nama.replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `wali-kelas-${kelasSlug}-${tab}.csv`;

    if (tab === 'ringkasan') {
      downloadCsv(
        filename,
        [
          'No',
          'NIS',
          'Nama Siswa',
          'L/P',
          'Hadir',
          'Sakit',
          'Izin',
          'Alpa',
          'Total Presensi',
          '% Kehadiran',
          'Dinilai',
          'Rata-rata Nilai',
          'Tuntas',
          'Belum Tuntas',
          'Remedial',
          'Pengayaan',
        ],
        filteredSiswa.map((s, idx) => [
          idx + 1,
          s.nis,
          s.nama,
          s.jk,
          s.presensi.hadir,
          s.presensi.sakit,
          s.presensi.izin,
          s.presensi.alpa,
          s.presensi.total,
          s.presensi.total > 0 ? s.presensi.persenHadir : '',
          s.nilai.jumlahDinilai,
          s.nilai.jumlahDinilai > 0 ? s.nilai.rataRata : '',
          s.nilai.jumlahTuntas,
          s.nilai.jumlahBelumTuntas,
          s.nilai.jumlahRemedial,
          s.nilai.jumlahPengayaan,
        ]),
      );
      return;
    }

    if (tab === 'presensi') {
      downloadCsv(
        filename,
        ['No', 'NIS', 'Nama Siswa', 'Hadir', 'Sakit', 'Izin', 'Alpa', 'Total', '% Kehadiran'],
        filteredSiswa.map((s, idx) => [
          idx + 1,
          s.nis,
          s.nama,
          s.presensi.hadir,
          s.presensi.sakit,
          s.presensi.izin,
          s.presensi.alpa,
          s.presensi.total,
          s.presensi.total > 0 ? s.presensi.persenHadir : '',
        ]),
      );
      return;
    }

    if (tab === 'nilai') {
      downloadCsv(
        filename,
        [
          'No',
          'Mata Pelajaran',
          'Guru Pengampu',
          'Jumlah Penilaian',
          'Dinilai',
          'Rata-rata',
          'Tuntas',
          'Belum Tuntas',
          'Remedial',
          'Pengayaan',
        ],
        perMapel.map((m, idx) => [
          idx + 1,
          m.mapel,
          m.guru.join(', '),
          m.jumlahPenilaian,
          m.jumlahDinilai,
          m.jumlahDinilai > 0 ? m.rataRata : '',
          m.tuntasCount,
          m.belumTuntasCount,
          m.remedialCount,
          m.pengayaanCount,
        ]),
      );
      return;
    }

    downloadCsv(
      filename,
      ['No', 'Tanggal', 'Siswa', 'NIS', 'Kategori', 'Catatan Bimbingan', 'Tindak Lanjut', 'Dicatat Oleh'],
      filteredCatatan.map((c, idx) => [
        idx + 1,
        c.tanggal.slice(0, 10),
        c.namaSiswa || 'Umum / Kelas',
        c.nis,
        c.kategori,
        extractPlainText(c.catatan),
        c.tindakLanjut,
        c.namaGuru,
      ]),
    );
  };

  if (kelasQuery.isLoading) {
    return (
      <div className="space-y-5">
        <div className="no-print">
          <h1 className="text-[13px] font-medium">Wali Kelas</h1>
        </div>
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] py-12 text-sm text-[var(--text-muted)] shadow-[var(--shadow)]">
          <CircleNotch size={18} className="animate-spin" aria-hidden="true" />
          <span>Memuat data kelas binaan...</span>
        </div>
      </div>
    );
  }

  if (kelasQuery.isError) {
    return (
      <div className="space-y-5">
        <div className="no-print">
          <h1 className="text-[13px] font-medium">Wali Kelas</h1>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]">
          <p role="alert" className="text-sm text-[var(--danger)]">
            {kelasQuery.error instanceof Error
              ? kelasQuery.error.message
              : 'Gagal memuat data kelas binaan.'}
          </p>
        </div>
      </div>
    );
  }

  if (kelasItems.length === 0) {
    return (
      <div className="space-y-5">
        <div className="no-print">
          <h1 className="text-[13px] font-medium">Wali Kelas</h1>
        </div>
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--text-muted)]">
          Anda belum terdaftar sebagai wali kelas. Menu ini aktif otomatis setelah admin mencatat
          nama Anda sebagai wali kelas pada data kelas.
        </div>
      </div>
    );
  }

  const ringkasan = rekap?.ringkasan;
  const summaryCards = [
    { label: 'Total Siswa', val: ringkasan?.totalSiswa ?? 0, tone: 'text-[var(--primary)]' },
    {
      label: 'Kehadiran Rata-rata',
      val: ringkasan && ringkasan.totalPertemuan > 0 ? persenText(ringkasan.persenHadir) : '-',
      tone: 'text-[var(--success)]',
    },
    {
      label: 'Perlu Perhatian',
      val: ringkasan?.siswaPerluPerhatian ?? 0,
      tone: 'text-fern-700',
    },
    {
      label: 'Remedial / Pengayaan',
      val: ringkasan ? `${ringkasan.totalRemedial} / ${ringkasan.totalPengayaan}` : '0 / 0',
      tone: 'text-[var(--primary)]',
    },
    { label: 'Catatan Bimbingan', val: ringkasan?.totalCatatan ?? 0, tone: 'text-[var(--primary)]' },
  ];

  const renderStatusRemedial = (siswa: WaliKelasSiswaRekap) => {
    const { jumlahBelumTuntas, jumlahDinilai, jumlahTuntas } = siswa.nilai;
    if (jumlahDinilai === 0) return <span className="text-[var(--text-muted)]">-</span>;
    return (
      <div>
        <div>
          {jumlahTuntas}/{jumlahDinilai}
        </div>
        {jumlahBelumTuntas > 0 ? (
          <div className="text-[10px] font-medium text-[var(--danger)]">
            {jumlahBelumTuntas} belum tuntas
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Tabel rekap memiliki hingga 10 kolom: cetak mendatar agar tidak sempit. */}
      <style>{'@media print { @page { size: A4 landscape; margin: 10mm; } }'}</style>
      <div className="no-print">
        <h1 className="text-[13px] font-medium">
          Wali Kelas{activeKelas ? ` — ${activeKelas}` : ''}
        </h1>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-center">
        <div className="filter-row-scroll max-sm:mx-auto">
          {kelasItems.length > 1 ? (
            <select
              aria-label="Pilih kelas binaan"
              value={activeKelas}
              onChange={(e) => {
                setSelectedKelas(e.target.value);
                setNotice(null);
              }}
              className="filter-select min-h-[44px]"
            >
              {kelasItems.map((k) => (
                <option key={k.id} value={k.nama}>
                  {k.nama}
                </option>
              ))}
            </select>
          ) : null}
          <span className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3.5 text-xs font-medium text-[var(--text-muted)]">
            Periode aktif: {effectiveTahun} · Semester {effectiveSemester}
          </span>
        </div>

        <div className="action-row-scroll max-sm:mx-auto">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!rekap}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-sm font-medium hover:bg-[var(--nav-hover-bg)] disabled:opacity-50 cursor-pointer"
          >
            <FileXls size={16} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!rekap}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-sm font-medium hover:bg-[var(--nav-hover-bg)] disabled:opacity-50 cursor-pointer"
          >
            <Printer size={16} aria-hidden="true" />
            <span>Cetak</span>
          </button>
          {tab === 'catatan' ? (
            <button
              type="button"
              onClick={openAddCatatan}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <Plus size={16} weight="bold" aria-hidden="true" />
              <span>Tambah Catatan</span>
            </button>
          ) : null}
        </div>
      </div>

      {rekap ? (
        <div className="print-only text-[var(--text)]">
          <PrintKop
            profil={profil}
            title="REKAP WALI KELAS"
            subtitle={`Kelas ${rekap.kelas.nama} · Semester ${effectiveSemester} · Tahun Pelajaran ${effectiveTahun}`}
          />
          <DocIdentity
            rows={[
              { label: 'Wali Kelas', value: rekap.kelas.waliKelas || user.nama },
              { label: 'Kelas Binaan', value: rekap.kelas.nama },
              { label: 'Tahun / Semester', value: `${effectiveTahun} - Semester ${effectiveSemester}` },
              { label: 'Jumlah Siswa', value: `${rekap.siswa.length} siswa` },
            ]}
          />

          {tab === 'ringkasan' ? (
            <>
              <h2 className="print-doc-heading mt-4 text-[13px]">Rekap Siswa & Kehadiran</h2>
              <table className="mt-2 w-full border-collapse text-[9px]">
                <colgroup className="print-colgroup">
                  {['4%', '8%', '30%', '4%', '6%', '5%', '5%', '5%', '18%', '15%'].map((width, index) => (
                    <col key={index} style={{ width }} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {['No', 'NIS', 'Nama Siswa', 'L/P', 'Hadir', 'Sakit', 'Izin', 'Alpa', 'Rata-rata Nilai', 'Belum Tuntas'].map(
                      (head) => (
                        <th key={head} className="font-normal text-[13px]">
                          {head}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rekap.siswa.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="border border-black px-2 py-3 text-center">
                        Belum ada siswa aktif di kelas ini.
                      </td>
                    </tr>
                  ) : (
                    rekap.siswa.map((s, idx) => (
                      <tr key={s.id}>
                        <td className="border border-black px-1.5 py-1 text-center">{idx + 1}</td>
                        <td className="border border-black px-1.5 py-1">{s.nis}</td>
                        <td className="border border-black px-1.5 py-1">{s.nama}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{s.jk}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{s.presensi.hadir}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{s.presensi.sakit}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{s.presensi.izin}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{s.presensi.alpa}</td>
                        <td className="border border-black px-1.5 py-1 text-center">
                          {s.nilai.jumlahDinilai > 0 ? s.nilai.rataRata : '-'}
                        </td>
                        <td className="border border-black px-1.5 py-1 text-center">
                          {s.nilai.jumlahBelumTuntas}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </>
          ) : null}

          {tab === 'presensi' ? (
            <>
              <h2 className="print-doc-heading mt-4 text-[13px]">Rekap Kehadiran per Siswa</h2>
              <table className="mt-2 w-full border-collapse text-[9px]">
                <colgroup className="print-colgroup">
                  {['5%', '10%', '38%', '7%', '6%', '6%', '6%', '7%', '15%'].map((width, index) => (
                    <col key={index} style={{ width }} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {['No', 'NIS', 'Nama Siswa', 'Hadir', 'Sakit', 'Izin', 'Alpa', 'Total', '% Kehadiran'].map(
                      (head) => (
                        <th key={head} className="font-normal text-[13px]">
                          {head}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rekap.siswa.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="border border-black px-2 py-3 text-center">
                        Belum ada siswa aktif di kelas ini.
                      </td>
                    </tr>
                  ) : (
                    rekap.siswa.map((s, idx) => (
                      <tr key={s.id}>
                        <td className="border border-black px-1.5 py-1 text-center">{idx + 1}</td>
                        <td className="border border-black px-1.5 py-1">{s.nis}</td>
                        <td className="border border-black px-1.5 py-1">{s.nama}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{s.presensi.hadir}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{s.presensi.sakit}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{s.presensi.izin}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{s.presensi.alpa}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{s.presensi.total}</td>
                        <td className="border border-black px-1.5 py-1 text-center">
                          {s.presensi.total > 0 ? persenText(s.presensi.persenHadir) : '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              <h2 className="print-doc-heading mt-4 text-[13px]">Riwayat Pertemuan & Presensi Kelas</h2>
              <table className="mt-2 w-full border-collapse text-[9px]">
                <colgroup className="print-colgroup">
                  {['4%', '9%', '15%', '15%', '6%', '5%', '5%', '5%', '5%', '31%'].map((width, index) => (
                    <col key={index} style={{ width }} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {['No', 'Tanggal', 'Mapel', 'Guru', 'Jam', 'Hadir', 'Sakit', 'Izin', 'Alpa', 'Keterangan'].map(
                      (head) => (
                        <th key={head} className="font-normal text-[13px]">
                          {head}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rekap.meetings.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="border border-black px-2 py-3 text-center">
                        Belum ada data presensi kelas.
                      </td>
                    </tr>
                  ) : (
                    rekap.meetings.map((m, idx) => (
                      <tr key={m.id}>
                        <td className="border border-black px-1.5 py-1 text-center">{idx + 1}</td>
                        <td className="border border-black px-1.5 py-1">{formatTanggalIndo(m.tanggal)}</td>
                        <td className="border border-black px-1.5 py-1">{m.mapel}</td>
                        <td className="border border-black px-1.5 py-1">{m.namaGuru}</td>
                        <td className="border border-black px-1.5 py-1">{m.jamKe}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{m.hadir}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{m.sakit}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{m.izin}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{m.alpa}</td>
                        <td className="border border-black px-1.5 py-1">{m.keterangan || '-'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </>
          ) : null}

          {tab === 'nilai' ? (
            <>
              <h2 className="print-doc-heading mt-4 text-[13px]">Rekap Nilai per Mata Pelajaran</h2>
              <table className="mt-2 w-full border-collapse text-[9px]">
                <colgroup className="print-colgroup">
                  {['4%', '16%', '18%', '8%', '7%', '8%', '7%', '11%', '11%', '10%'].map((width, index) => (
                    <col key={index} style={{ width }} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {['No', 'Mata Pelajaran', 'Guru Pengampu', 'Penilaian', 'Dinilai', 'Rata-rata', 'Tuntas', 'Belum Tuntas', 'Remedial', 'Pengayaan'].map(
                      (head) => (
                        <th key={head} className="font-normal text-[13px]">
                          {head}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rekap.perMapel.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="border border-black px-2 py-3 text-center">
                        Belum ada nilai untuk filter ini.
                      </td>
                    </tr>
                  ) : (
                    rekap.perMapel.map((m, idx) => (
                      <tr key={m.mapel}>
                        <td className="border border-black px-1.5 py-1 text-center">{idx + 1}</td>
                        <td className="border border-black px-1.5 py-1">{m.mapel}</td>
                        <td className="border border-black px-1.5 py-1">{m.guru.join(', ')}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{m.jumlahPenilaian}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{m.jumlahDinilai}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{m.rataRata}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{m.tuntasCount}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{m.belumTuntasCount}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{m.remedialCount}</td>
                        <td className="border border-black px-1.5 py-1 text-center">{m.pengayaanCount}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              <h2 className="print-doc-heading mt-4 text-[13px]">Rincian Nilai per Penilaian</h2>
              {rekap.assessments.length === 0 ? (
                <p className="mt-2 text-[10px]">Belum ada penilaian pada filter ini.</p>
              ) : (
                rekap.assessments.map((a) => (
                  <div key={a.id} className="mt-3 break-inside-avoid">
                    <div className="text-[11px]">
                      <strong>{a.judul}</strong> — {a.mapel} · {a.namaGuru} · KKM {a.kkm} · Rata-rata{' '}
                      {a.rataRata} · Tuntas {a.tuntasCount}/{a.totalSiswa} · Remedial {a.remedialCount}{' '}
                      · Pengayaan {a.pengayaanCount}
                    </div>
                    <table className="mt-1 w-full border-collapse text-[9px]">
                      <colgroup className="print-colgroup">
                        {['4%', '8%', '22%', '6%', '7%', '8%', '11%', '14%', '20%'].map((width, index) => (
                          <col key={index} style={{ width }} />
                        ))}
                      </colgroup>
                      <thead>
                        <tr>
                          {['No', 'NIS', 'Nama Siswa', 'Nilai', 'Remedial', 'Nilai Akhir', 'Status', 'Pengayaan', 'Catatan'].map(
                            (head) => (
                              <th key={head} className="font-normal text-[13px]">
                                {head}
                              </th>
                            ),
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {a.items.map((it, idx) => (
                          <tr key={`${it.nis}-${it.namaSiswa}-${idx}`}>
                            <td className="border border-black px-1.5 py-1 text-center">{idx + 1}</td>
                            <td className="border border-black px-1.5 py-1">{it.nis}</td>
                            <td className="border border-black px-1.5 py-1">{it.namaSiswa}</td>
                            <td className="border border-black px-1.5 py-1 text-center">{it.nilai}</td>
                            <td className="border border-black px-1.5 py-1 text-center">
                              {it.remedial !== null ? it.remedial : '-'}
                            </td>
                            <td className="border border-black px-1.5 py-1 text-center">{it.nilaiAkhir}</td>
                            <td className="border border-black px-1.5 py-1 text-center">
                              {it.tuntas ? 'Tuntas' : 'Belum Tuntas'}
                            </td>
                            <td className="border border-black px-1.5 py-1">{it.pengayaan || '-'}</td>
                            <td className="border border-black px-1.5 py-1">{it.catatan || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))
              )}
            </>
          ) : null}

          {tab === 'catatan' ? (
            <>
              <h2 className="print-doc-heading mt-4 text-[13px]">Catatan Bimbingan Wali Kelas</h2>
              <table className="mt-2 w-full border-collapse text-[9px]">
                <colgroup className="print-colgroup">
                  {['4%', '10%', '17%', '11%', '27%', '18%', '13%'].map((width, index) => (
                    <col key={index} style={{ width }} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {['No', 'Tanggal', 'Siswa', 'Kategori', 'Catatan Bimbingan', 'Tindak Lanjut', 'Dicatat Oleh'].map(
                      (head) => (
                        <th key={head} className="font-normal text-[13px]">
                          {head}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rekap.catatan.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="border border-black px-2 py-3 text-center">
                        Belum ada catatan bimbingan.
                      </td>
                    </tr>
                  ) : (
                    rekap.catatan.map((c, idx) => (
                      <tr key={c.id}>
                        <td className="border border-black px-1.5 py-1 text-center">{idx + 1}</td>
                        <td className="border border-black px-1.5 py-1">{formatTanggalIndo(c.tanggal)}</td>
                        <td className="border border-black px-1.5 py-1">
                          {c.namaSiswa || 'Umum / Kelas'}
                        </td>
                        <td className="border border-black px-1.5 py-1">{c.kategori}</td>
                        <td className="border border-black px-1.5 py-1">
                          <RichDocContent value={c.catatan} className="doc-rich-table" fallback="-" />
                        </td>
                        <td className="border border-black px-1.5 py-1">{c.tindakLanjut || '-'}</td>
                        <td className="border border-black px-1.5 py-1">{c.namaGuru}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </>
          ) : null}

          <PrintSignature profil={profil} user={user} />
        </div>
      ) : null}

      <section className="no-print space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
          {summaryCards.map((s) => (
            <div
              key={s.label}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-2 shadow-[var(--shadow)] sm:rounded-2xl sm:p-4"
            >
              <div className="text-[9px] leading-tight text-[var(--text-muted)] sm:text-xs">
                {s.label}
              </div>
              <div className={`mt-0.5 text-base font-semibold sm:mt-1 sm:text-2xl ${s.tone}`}>
                {s.val}
              </div>
            </div>
          ))}
        </div>

        <div
          role="group"
          aria-label="Bagian rekap wali kelas"
          className="segmented segmented-nowrap"
        >
          <button
            type="button"
            aria-pressed={tab === 'ringkasan'}
            onClick={() => setTab('ringkasan')}
          >
            <UsersThree size={16} aria-hidden="true" className="hidden sm:block" />
            <span className="sm:hidden">Ringkasan</span>
            <span className="hidden sm:inline">Ringkasan Siswa</span>
          </button>
          <button
            type="button"
            aria-pressed={tab === 'presensi'}
            onClick={() => setTab('presensi')}
          >
            <CalendarCheck size={16} aria-hidden="true" className="hidden sm:block" />
            <span className="sm:hidden">Presensi</span>
            <span className="hidden sm:inline">Rekap Presensi</span>
          </button>
          <button type="button" aria-pressed={tab === 'nilai'} onClick={() => setTab('nilai')}>
            <ClipboardText size={16} aria-hidden="true" className="hidden sm:block" />
            <span className="sm:hidden">Nilai</span>
            <span className="hidden sm:inline">Rekap Nilai &amp; Remedial</span>
          </button>
          <button type="button" aria-pressed={tab === 'catatan'} onClick={() => setTab('catatan')}>
            <NotePencil size={16} aria-hidden="true" className="hidden sm:block" />
            <span className="sm:hidden">Catatan ({catatanList.length})</span>
            <span className="hidden sm:inline">Catatan Bimbingan ({catatanList.length})</span>
          </button>
        </div>

        {notice ? (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-xl border px-4 py-3 text-center text-sm ${
              notice.type === 'ok'
                ? 'border-[var(--success)]/30 bg-[var(--success-bg)] text-[var(--success)]'
                : 'border-[var(--danger)]/30 bg-[var(--danger-bg)] text-[var(--danger)]'
            }`}
          >
            {notice.text}
          </div>
        ) : null}

        {rekapQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-[var(--text-muted)]">
            <CircleNotch size={18} className="animate-spin" aria-hidden="true" />
            <span>Memuat rekap kelas {activeKelas}...</span>
          </div>
        ) : rekapQuery.isError ? (
          <p role="alert" className="py-6 text-center text-sm text-[var(--danger)]">
            {rekapQuery.error instanceof Error
              ? rekapQuery.error.message
              : 'Gagal memuat rekap kelas.'}
          </p>
        ) : !rekap ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-sm text-[var(--text-muted)]">
            Belum ada data rekap untuk kelas ini.
          </div>
        ) : tab === 'ringkasan' ? (
          <div className="space-y-3">
            <search className="relative w-full sm:w-64">
              <MagnifyingGlass
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                type="search"
                value={siswaSearch}
                onChange={(e) => setSiswaSearch(e.target.value)}
                placeholder="Cari nama atau NIS siswa..."
                aria-label="Cari siswa..."
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] pl-9 pr-3 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
              />
            </search>

            <div
              tabIndex={0}
              role="region"
              aria-label="Ringkasan siswa kelas"
              data-empty={filteredSiswa.length === 0 ? '' : undefined}
              className="table-wrapper rounded-xl border border-[var(--border-subtle)]"
            >
              <table className="text-left text-[10px] sm:text-xs">
                <thead className="bg-[var(--surface-muted)] text-[13px] font-normal uppercase text-[var(--text-muted)] sm:text-xs">
                  <tr>
                    {[
                      'No',
                      'NIS',
                      'Nama Siswa',
                      'L/P',
                      'Kehadiran',
                      'S / I / A',
                      'Rata-rata Nilai',
                      'Tuntas',
                      'Catatan',
                    ].map((head) => (
                      <th
                        key={head}
                        scope="col"
                        className="border-b border-r border-[var(--border-subtle)] px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2.5"
                      >
                        {head}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredSiswa.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-3 py-5 text-center text-[10px] text-[var(--text-muted)] sm:px-4 sm:py-6 sm:text-xs"
                      >
                        {siswaList.length === 0
                          ? `Belum ada siswa aktif di kelas ${rekap.kelas.nama}.`
                          : 'Tidak ada siswa yang cocok dengan pencarian.'}
                      </td>
                    </tr>
                  ) : (
                    filteredSiswa.map((s, idx) => (
                      <tr
                        key={s.id}
                        className="group transition-colors hover:bg-[var(--surface-muted)]/70"
                      >
                        <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-[10px] text-[var(--text-muted)] sm:px-3 sm:py-2 sm:text-xs">
                          {idx + 1}
                        </td>
                        <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 font-mono text-[10px] sm:px-3 sm:py-2 sm:text-xs">
                          {s.nis}
                        </td>
                        <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 font-medium sm:px-3 sm:py-2">
                          {s.nama}
                        </td>
                        <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                          {s.jk}
                        </td>
                        <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2">
                          {s.presensi.total > 0 ? (
                            <>
                              <span className="font-medium">{persenText(s.presensi.persenHadir)}</span>
                              <span className="ml-1 text-[10px] text-[var(--text-muted)]">
                                ({s.presensi.hadir}/{s.presensi.total})
                              </span>
                            </>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td
                          className={`border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2 ${
                            s.presensi.alpa > 0 ? 'text-[var(--danger)]' : ''
                          }`}
                        >
                          {s.presensi.sakit} / {s.presensi.izin} / {s.presensi.alpa}
                        </td>
                        <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 sm:px-3 sm:py-2">
                          {s.nilai.jumlahDinilai > 0 ? s.nilai.rataRata : '-'}
                        </td>
                        <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2">
                          {renderStatusRemedial(s)}
                        </td>
                        <td className="border-b border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                          {s.jumlahCatatan}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : tab === 'presensi' ? (
          <div className="space-y-4">
            <search className="relative w-full sm:w-64">
              <MagnifyingGlass
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                type="search"
                value={siswaSearch}
                onChange={(e) => setSiswaSearch(e.target.value)}
                placeholder="Cari nama atau NIS siswa..."
                aria-label="Cari siswa..."
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] pl-9 pr-3 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
              />
            </search>

            <div className="space-y-2">
              <h2 className="text-sm font-semibold">Rekap Kehadiran per Siswa</h2>
              <div
                tabIndex={0}
                role="region"
                aria-label="Rekap kehadiran siswa"
                data-empty={filteredSiswa.length === 0 ? '' : undefined}
                className="table-wrapper rounded-xl border border-[var(--border-subtle)]"
              >
                <table className="text-left text-[10px] sm:text-xs">
                  <thead className="bg-[var(--surface-muted)] text-[13px] font-normal uppercase text-[var(--text-muted)] sm:text-xs">
                    <tr>
                      {['No', 'NIS', 'Nama Siswa', 'Hadir', 'Sakit', 'Izin', 'Alpa', 'Total', '% Kehadiran'].map(
                        (head) => (
                          <th
                            key={head}
                            scope="col"
                            className="border-b border-r border-[var(--border-subtle)] px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2.5"
                          >
                            {head}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSiswa.length === 0 ? (
                      <tr>
                        <td
                          colSpan={9}
                          className="px-3 py-5 text-center text-[10px] text-[var(--text-muted)] sm:px-4 sm:py-6 sm:text-xs"
                        >
                          {siswaList.length === 0
                            ? `Belum ada siswa aktif di kelas ${rekap.kelas.nama}.`
                            : 'Tidak ada siswa yang cocok dengan pencarian.'}
                        </td>
                      </tr>
                    ) : (
                      filteredSiswa.map((s, idx) => (
                        <tr
                          key={s.id}
                          className="group transition-colors hover:bg-[var(--surface-muted)]/70"
                        >
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-[10px] text-[var(--text-muted)] sm:px-3 sm:py-2 sm:text-xs">
                            {idx + 1}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 font-mono text-[10px] sm:px-3 sm:py-2 sm:text-xs">
                            {s.nis}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 font-medium sm:px-3 sm:py-2">
                            {s.nama}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                            {s.presensi.hadir}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                            {s.presensi.sakit}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                            {s.presensi.izin}
                          </td>
                          <td
                            className={`border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2 ${
                              s.presensi.alpa > 0 ? 'font-semibold text-[var(--danger)]' : ''
                            }`}
                          >
                            {s.presensi.alpa}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                            {s.presensi.total}
                          </td>
                          <td className="border-b border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 sm:px-3 sm:py-2">
                            {s.presensi.total > 0 ? (
                              <div className="flex items-center gap-2">
                                <span className="w-12 shrink-0 font-medium">
                                  {persenText(s.presensi.persenHadir)}
                                </span>
                                <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-fern-100 sm:block">
                                  <span
                                    className="block h-full rounded-full bg-[var(--primary)]"
                                    style={{
                                      width: `${Math.max(0, Math.min(100, s.presensi.persenHadir))}%`,
                                    }}
                                  />
                                </span>
                              </div>
                            ) : (
                              '-'
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-sm font-semibold">Riwayat Pertemuan & Presensi Kelas</h2>
              <div
                tabIndex={0}
                role="region"
                aria-label="Riwayat pertemuan kelas"
                data-empty={meetings.length === 0 ? '' : undefined}
                className="table-wrapper rounded-xl border border-[var(--border-subtle)]"
              >
                <table className="text-left text-[10px] sm:text-xs">
                  <thead className="bg-[var(--surface-muted)] text-[13px] font-normal uppercase text-[var(--text-muted)] sm:text-xs">
                    <tr>
                      {['No', 'Tanggal', 'Mapel', 'Guru', 'Jam', 'Hadir', 'Sakit', 'Izin', 'Alpa', 'Keterangan'].map(
                        (head) => (
                          <th
                            key={head}
                            scope="col"
                            className="border-b border-r border-[var(--border-subtle)] px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2.5"
                          >
                            {head}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {meetings.length === 0 ? (
                      <tr>
                        <td
                          colSpan={10}
                          className="px-3 py-5 text-center text-[10px] text-[var(--text-muted)] sm:px-4 sm:py-6 sm:text-xs"
                        >
                          Belum ada data presensi untuk kelas {rekap.kelas.nama}.
                        </td>
                      </tr>
                    ) : (
                      meetings.map((m, idx) => (
                        <tr
                          key={m.id}
                          className="group transition-colors hover:bg-[var(--surface-muted)]/70"
                        >
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-[10px] text-[var(--text-muted)] sm:px-3 sm:py-2 sm:text-xs">
                            {idx + 1}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2">
                            {formatTanggalIndo(m.tanggal)}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 sm:px-3 sm:py-2">
                            {m.mapel}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 sm:px-3 sm:py-2">
                            {m.namaGuru}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2">
                            {m.jamKe}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center font-medium text-[var(--success)] sm:px-3 sm:py-2">
                            {m.hadir}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                            {m.sakit}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                            {m.izin}
                          </td>
                          <td
                            className={`border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2 ${
                              m.alpa > 0 ? 'font-semibold text-[var(--danger)]' : ''
                            }`}
                          >
                            {m.alpa}
                          </td>
                          <td className="border-b border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 sm:px-3 sm:py-2">
                            {m.keterangan || '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : tab === 'nilai' ? (
          <div className="space-y-5">
            <div className="space-y-2">
              <h2 className="text-sm font-semibold">Rekap Nilai per Mata Pelajaran</h2>
              <div
                tabIndex={0}
                role="region"
                aria-label="Rekap nilai per mata pelajaran"
                data-empty={perMapel.length === 0 ? '' : undefined}
                className="table-wrapper rounded-xl border border-[var(--border-subtle)]"
              >
                <table className="text-left text-[10px] sm:text-xs">
                  <thead className="bg-[var(--surface-muted)] text-[13px] font-normal uppercase text-[var(--text-muted)] sm:text-xs">
                    <tr>
                      {[
                        'No',
                        'Mata Pelajaran',
                        'Guru Pengampu',
                        'Penilaian',
                        'Dinilai',
                        'Rata-rata',
                        'Tuntas',
                        'Belum Tuntas',
                        'Remedial',
                        'Pengayaan',
                      ].map((head) => (
                        <th
                          key={head}
                          scope="col"
                          className={`border-b border-r border-[var(--border-subtle)] last:border-r-0 px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2.5 ${
                            head === 'Aksi' ? 'w-[1%] text-center' : ''
                          }`}
                        >
                          {head}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {perMapel.length === 0 ? (
                      <tr>
                        <td
                          colSpan={10}
                          className="px-3 py-5 text-center text-[10px] text-[var(--text-muted)] sm:px-4 sm:py-6 sm:text-xs"
                        >
                          Belum ada nilai untuk kelas {rekap.kelas.nama} pada semester dan tahun
                          pelajaran ini.
                        </td>
                      </tr>
                    ) : (
                      perMapel.map((m, idx) => (
                        <tr
                          key={m.mapel}
                          className="group transition-colors hover:bg-[var(--surface-muted)]/70"
                        >
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-[10px] text-[var(--text-muted)] sm:px-3 sm:py-2 sm:text-xs">
                            {idx + 1}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 font-medium sm:px-3 sm:py-2">
                            {m.mapel}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 sm:px-3 sm:py-2">
                            {m.guru.join(', ') || '-'}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                            {m.jumlahPenilaian}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                            {m.jumlahDinilai}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 sm:px-3 sm:py-2">
                            {m.jumlahDinilai > 0 ? m.rataRata : '-'}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                            {m.tuntasCount}
                          </td>
                          <td
                            className={`border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2 ${
                              m.belumTuntasCount > 0 ? 'font-semibold text-[var(--danger)]' : ''
                            }`}
                          >
                            {m.belumTuntasCount}
                          </td>
                          <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                            {m.remedialCount}
                          </td>
                          <td className="border-b border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                            {m.pengayaanCount}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-sm font-semibold">Rincian Penilaian Lintas Mapel</h2>
              {assessments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-sm text-[var(--text-muted)]">
                  Belum ada penilaian untuk kelas {rekap.kelas.nama} pada semester dan tahun
                  pelajaran ini.
                </div>
              ) : (
                <div className="space-y-2">
                  {assessments.map((a) => (
                    <details
                      key={a.id}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)]"
                    >
                      <summary className="flex min-h-[52px] cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-[var(--surface-muted)]/60">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold">{a.judul}</div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {a.mapel} · {a.namaGuru} · KKM {a.kkm}
                            {a.tanggal ? ` · ${formatTanggalIndo(a.tanggal)}` : ''}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-1 font-medium text-[var(--text-muted)]">
                            Rata-rata {a.rataRata}
                          </span>
                          <span className="rounded-full bg-[var(--success-bg)] px-2.5 py-1 font-medium text-[var(--success)]">
                            Tuntas {a.tuntasCount}/{a.totalSiswa}
                          </span>
                          {a.remedialCount > 0 ? (
                            <span className="rounded-full border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-2.5 py-1 font-medium text-[var(--danger)]">
                              Remedial {a.remedialCount}
                            </span>
                          ) : null}
                          {a.pengayaanCount > 0 ? (
                            <span className="rounded-full bg-[var(--nav-active-bg)] px-2.5 py-1 font-medium text-[var(--primary)]">
                              Pengayaan {a.pengayaanCount}
                            </span>
                          ) : null}
                        </div>
                      </summary>
                      <div
                        tabIndex={0}
                        role="region"
                        aria-label={`Rincian nilai ${a.judul}`}
                        data-empty={a.items.length === 0 ? '' : undefined}
                        className="table-wrapper rounded-b-xl border-t border-[var(--border-subtle)]"
                      >
                        <table className="text-left text-[10px] sm:text-xs">
                          <thead className="bg-[var(--surface-muted)] text-[13px] font-normal uppercase text-[var(--text-muted)] sm:text-xs">
                            <tr>
                              {[
                                'No',
                                'NIS',
                                'Nama Siswa',
                                'Nilai',
                                'Remedial',
                                'Nilai Akhir',
                                'Status',
                                'Pengayaan',
                                'Catatan',
                              ].map((head) => (
                                <th
                                  key={head}
                                  scope="col"
                                  className="border-b border-r border-[var(--border-subtle)] px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2.5"
                                >
                                  {head}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {a.items.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={9}
                                  className="px-3 py-4 text-center text-[10px] text-[var(--text-muted)] sm:text-xs"
                                >
                                  Belum ada nilai siswa pada penilaian ini.
                                </td>
                              </tr>
                            ) : (
                              a.items.map((it, idx) => (
                                <tr
                                  key={`${it.siswaId ?? 'x'}-${it.nis}-${it.namaSiswa}-${idx}`}
                                  className="group transition-colors hover:bg-[var(--surface-muted)]/70"
                                >
                                  <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-[10px] text-[var(--text-muted)] sm:px-3 sm:py-2 sm:text-xs">
                                    {idx + 1}
                                  </td>
                                  <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 font-mono text-[10px] sm:px-3 sm:py-2 sm:text-xs">
                                    {it.nis}
                                  </td>
                                  <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 font-medium sm:px-3 sm:py-2">
                                    {it.namaSiswa}
                                  </td>
                                  <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                                    {it.nilai}
                                  </td>
                                  <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center sm:px-3 sm:py-2">
                                    {it.remedial !== null ? it.remedial : '-'}
                                  </td>
                                  <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 text-center font-semibold sm:px-3 sm:py-2">
                                    {it.nilaiAkhir}
                                  </td>
                                  <td
                                    className={`border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 whitespace-nowrap font-medium sm:px-3 sm:py-2 ${
                                      it.tuntas
                                        ? 'text-[var(--success)]'
                                        : 'text-[var(--danger)]'
                                    }`}
                                  >
                                    {it.tuntas ? 'Tuntas' : 'Belum Tuntas'}
                                  </td>
                                  <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 sm:px-3 sm:py-2">
                                    {it.pengayaan || '-'}
                                  </td>
                                  <td className="border-b border-[var(--border-subtle)] group-last:border-b-0 px-2 py-1.5 sm:px-3 sm:py-2">
                                    {it.catatan || '-'}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <search className="relative w-full sm:w-64">
                <MagnifyingGlass
                  size={16}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                />
                <input
                  type="search"
                  value={catatanSearch}
                  onChange={(e) => setCatatanSearch(e.target.value)}
                  placeholder="Cari siswa, kategori, atau catatan..."
                  aria-label="Cari catatan bimbingan..."
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] pl-9 pr-3 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                />
              </search>
              <select
                aria-label="Filter kategori bimbingan"
                value={catatanKategori}
                onChange={(e) => setCatatanKategori(e.target.value)}
                className="filter-select min-h-[44px]"
              >
                <option value="">Semua Kategori</option>
                {WALI_KELAS_KATEGORI_OPTIONS.map((kategori) => (
                  <option key={kategori} value={kategori}>
                    {kategori}
                  </option>
                ))}
              </select>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label="Catatan bimbingan wali kelas"
              data-empty={filteredCatatan.length === 0 ? '' : undefined}
              className="table-wrapper rounded-xl border border-[var(--border-subtle)]"
            >
              <table className="text-left text-[10px] sm:text-xs">
                <thead className="bg-[var(--surface-muted)] text-[13px] font-normal uppercase text-[var(--text-muted)] sm:text-xs">
                  <tr>
                    {['No', 'Tanggal', 'Siswa', 'Kategori', 'Catatan Bimbingan', 'Tindak Lanjut', 'Aksi'].map(
                      (head) => (
                        <th
                          key={head}
                          scope="col"
                          className={`border-b border-r border-[var(--border-subtle)] last:border-r-0 px-2 py-1.5 whitespace-nowrap sm:px-3 sm:py-2.5 ${
                            head === 'Aksi' ? 'w-[1%] text-center' : ''
                          }`}
                        >
                          {head}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {filteredCatatan.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-3 py-5 text-center text-[10px] text-[var(--text-muted)] sm:px-4 sm:py-6 sm:text-xs"
                      >
                        {catatanList.length === 0
                          ? 'Belum ada catatan bimbingan. Klik "Tambah Catatan" untuk mencatat bimbingan siswa.'
                          : 'Tidak ada catatan yang cocok dengan pencarian.'}
                      </td>
                    </tr>
                  ) : (
                    filteredCatatan.map((item, idx) => (
                      <tr
                        key={item.id}
                        className="group align-top transition-colors hover:bg-[var(--surface-muted)]/70"
                      >
                        <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-2 text-[10px] text-[var(--text-muted)] sm:px-3 sm:text-xs">
                          {idx + 1}
                        </td>
                        <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-2 whitespace-nowrap sm:px-3">
                          {formatTanggalIndo(item.tanggal)}
                        </td>
                        <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-2 sm:px-3">
                          {item.namaSiswa ? (
                            <>
                              <div className="font-medium">{item.namaSiswa}</div>
                              <div className="font-mono text-[10px] text-[var(--text-muted)]">
                                {item.nis}
                              </div>
                            </>
                          ) : (
                            <span className="text-[var(--text-muted)]">Umum / Kelas</span>
                          )}
                        </td>
                        <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-2 whitespace-nowrap sm:px-3">
                          <span className="inline-flex items-center rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                            {item.kategori}
                          </span>
                        </td>
                        <td className="max-w-md border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-2 sm:px-3">
                          <RichDocContent value={item.catatan} className="doc-rich-table" fallback="-" />
                          <div className="mt-1 text-[10px] text-[var(--text-muted)]">
                            Oleh {item.namaGuru}
                          </div>
                        </td>
                        <td className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 px-2 py-2 sm:px-3">
                          {item.tindakLanjut || '-'}
                        </td>
                        <td className="w-[1%] border-b border-[var(--border-subtle)] group-last:border-b-0 px-2 py-2 text-center sm:px-3">
                          <TableRowActions
                            label={`Aksi catatan ${item.namaSiswa || 'umum'} ${item.tanggal}`}
                            actions={[
                              {
                                label: 'Lihat',
                                icon: <Eye size={15} aria-hidden="true" />,
                                onSelect: () => setPreviewCatatan(item),
                              },
                              ...(item.userId === user.id
                                ? [
                                    {
                                      label: 'Edit',
                                      icon: <PencilSimple size={15} aria-hidden="true" />,
                                      onSelect: () => openEditCatatan(item),
                                    },
                                    {
                                      label: 'Hapus',
                                      danger: true,
                                      disabled: delMut.isPending,
                                      icon:
                                        delMut.isPending && delMut.variables === item.id ? (
                                          <CircleNotch
                                            size={15}
                                            weight="bold"
                                            className="animate-spin"
                                            aria-hidden="true"
                                          />
                                        ) : (
                                          <Trash size={15} aria-hidden="true" />
                                        ),
                                      onSelect: async () => {
                                        const yakin = await confirm({
                                          title: 'Hapus catatan bimbingan?',
                                          description: `Catatan tanggal ${formatTanggalIndo(item.tanggal)} akan dihapus.`,
                                        });
                                        if (yakin) delMut.mutate(item.id);
                                      },
                                    },
                                  ]
                                : []),
                            ]}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <ModalDialog
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setFormErr('');
        }}
        title={editingId !== null ? 'Edit Catatan Bimbingan' : 'Tambah Catatan Bimbingan'}
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setFormErr('');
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
              <label htmlFor="wali-catatan-tanggal" className="form-label">
                Tanggal *
              </label>
              <DatePickerInput
                id="wali-catatan-tanggal"
                required
                value={form.tanggal}
                onChange={(val) => setForm({ ...form, tanggal: val })}
              />
            </div>

            <label className="form-field">
              <span className="form-label">Kategori *</span>
              <select
                required
                value={form.kategori}
                onChange={(e) => setForm({ ...form, kategori: e.target.value })}
                className="form-control"
              >
                {WALI_KELAS_KATEGORI_OPTIONS.map((kategori) => (
                  <option key={kategori} value={kategori}>
                    {kategori}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="form-field">
            <span className="form-label">Siswa Binaan</span>
            <select
              value={form.siswaId ?? ''}
              onChange={(e) =>
                setForm({ ...form, siswaId: e.target.value ? Number(e.target.value) : null })
              }
              className="form-control"
            >
              <option value="">Umum / Seluruh Kelas</option>
              {siswaList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nama} ({s.nis})
                </option>
              ))}
            </select>
          </label>

          <RichTextField
            label="Catatan Bimbingan *"
            required
            rows={4}
            placeholder="Uraian bimbingan, permasalahan, atau perkembangan siswa..."
            value={form.catatan}
            onChange={(val) => setForm({ ...form, catatan: val })}
          />

          <label className="form-field">
            <span className="form-label">Tindak Lanjut</span>
            <input
              maxLength={255}
              placeholder="Opsional: langkah tindak lanjut"
              value={form.tindakLanjut}
              onChange={(e) => setForm({ ...form, tindakLanjut: e.target.value })}
              className="form-control"
            />
          </label>

          <div className="form-actions">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setFormErr('');
              }}
              className="min-h-[44px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saveMut.isPending}
              className="min-h-[44px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              {saveMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <DocPreviewModal
        open={previewCatatan !== null}
        onClose={() => setPreviewCatatan(null)}
        title={
          previewCatatan?.namaSiswa
            ? `Catatan Bimbingan — ${previewCatatan.namaSiswa}`
            : 'Catatan Bimbingan Kelas'
        }
        subtitle={
          previewCatatan
            ? `Kelas ${activeKelas || '-'} · ${formatTanggalIndo(previewCatatan.tanggal)} · ${effectiveTahun} Semester ${effectiveSemester}`
            : undefined
        }
        meta={
          previewCatatan
            ? [
                { label: 'Tanggal', value: formatTanggalIndo(previewCatatan.tanggal) },
                {
                  label: 'Siswa',
                  value: previewCatatan.namaSiswa
                    ? `${previewCatatan.namaSiswa}${previewCatatan.nis ? ` (${previewCatatan.nis})` : ''}`
                    : 'Umum / Kelas',
                },
                { label: 'Kategori', value: previewCatatan.kategori || '-' },
                { label: 'Dicatat Oleh', value: previewCatatan.namaGuru || '-' },
              ]
            : []
        }
        sections={
          previewCatatan
            ? [
                {
                  fields: [
                    { label: 'Catatan Bimbingan', value: previewCatatan.catatan, rich: true },
                    { label: 'Tindak Lanjut', value: previewCatatan.tindakLanjut || '-' },
                  ],
                },
              ]
            : []
        }
        onEdit={
          previewCatatan && previewCatatan.userId === user.id
            ? () => openEditCatatan(previewCatatan)
            : undefined
        }
        onPrint={() => window.print()}
      />
    </div>
  );
}
