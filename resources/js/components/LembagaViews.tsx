import {
  JENIS_NAMA_KELAS_OPTIONS,
  KURIKULUM_OPTIONS,
  MAPEL_KELOMPOK_OPTIONS,
  MAPEL_KURIKULUM_OPTIONS,
  SISTEM_PENILAIAN_OPTIONS,
  TAHUN_PELAJARAN_OPTIONS,
  type LembagaKelasItem,
  type LembagaMapelItem,
  type PengaturanAplikasi,
} from '@madrasah/shared';
import {
  CircleNotch,
  Copy,
  FileXls,
  PencilSimple,
  Plus,
  Printer,
  Trash,
} from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { copyTsv, downloadCsv } from '../lib/csv';
import { useConfirm } from './ConfirmDialog';
import { DataTable } from './DataTable';
import { ModalDialog } from './ModalDialog';
import { TableRowActions } from './TableRowActions';

export function LembagaPengaturanView() {
  const qc = useQueryClient();
  const pengaturanQuery = useQuery({
    queryKey: ['admin', 'pengaturan'],
    queryFn: () => api.getPengaturanAplikasi(),
  });

  const [form, setForm] = useState<PengaturanAplikasi>({
    tahunPelajaranAktif: TAHUN_PELAJARAN_OPTIONS[1] ?? '2026/2027',
    sistemPenilaian: 'paket',
    semesterAktif: 'Ganjil',
    fiturMobile: false,
    recaptchaAktif: false,
    recaptchaSiteKey: '',
    recaptchaSecretKey: '',
  });
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    const p = pengaturanQuery.data?.pengaturan;
    if (!p) return;
    setForm({
      tahunPelajaranAktif: p.tahunPelajaranAktif,
      sistemPenilaian: p.sistemPenilaian,
      semesterAktif: p.semesterAktif,
      fiturMobile: p.fiturMobile,
      recaptchaAktif: p.recaptchaAktif,
      recaptchaSiteKey: p.recaptchaSiteKey,
      recaptchaSecretKey: p.recaptchaSecretKey,
    });
  }, [pengaturanQuery.data?.pengaturan]);

  const saveMut = useMutation({
    mutationFn: () => api.updatePengaturanAplikasi(form),
    onSuccess: (res) => {
      setSavedMsg(res.message);
      void qc.invalidateQueries({ queryKey: ['admin', 'pengaturan'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'lembaga', 'profil'] });
      void qc.invalidateQueries({ queryKey: ['lembaga', 'profil'] });
      // Periode aktif memengaruhi daftar siswa, jadwal, dashboard, dan rekap wali kelas.
      void qc.invalidateQueries({ queryKey: ['admin'] });
      void qc.invalidateQueries({ queryKey: ['siswa'] });
      void qc.invalidateQueries({ queryKey: ['jadwal'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['wali-kelas'] });
    },
  });

  const tahunOptions = useMemo(
    () => Array.from(new Set([form.tahunPelajaranAktif, ...TAHUN_PELAJARAN_OPTIONS])),
    [form.tahunPelajaranAktif],
  );
  const sistemAktif =
    SISTEM_PENILAIAN_OPTIONS.find((option) => option.value === form.sistemPenilaian) ??
    SISTEM_PENILAIAN_OPTIONS[0];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[13px] font-medium">Pengaturan</h1>
      </div>

      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          setSavedMsg('');
          saveMut.mutate();
        }}
        className="space-y-5"
      >
        {savedMsg ? (
          <p role="status" className="text-center text-sm text-[var(--success)]">
            {savedMsg}
          </p>
        ) : null}
        {saveMut.error ? (
          <p role="alert" className="text-center text-sm text-[var(--danger)]">
            {saveMut.error.message}
          </p>
        ) : null}

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-4">
            <div className="-mx-5 border-b border-[var(--border-subtle)] px-5 pb-3">
              <h2 className="text-base font-semibold">Halaman Login Aplikasi</h2>
            </div>

            <p className="rounded-xl border border-fern-300 bg-fern-50 p-3.5 text-sm leading-relaxed text-fern-900">
              Halaman ini digunakan untuk menentukan tahun ajaran dan semester default pada halaman
              login. Silakan aktifkan tahun ajaran dan semester sesuai yang berjalan di madrasah
              Anda.
            </p>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Tahun Ajaran Aktif</span>
              <select
                value={form.tahunPelajaranAktif}
                onChange={(e) => setForm({ ...form, tahunPelajaranAktif: e.target.value })}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
              >
                {tahunOptions.map((tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Sistem Penilaian</span>
              <select
                value={form.sistemPenilaian}
                onChange={(e) =>
                  setForm({
                    ...form,
                    sistemPenilaian: e.target.value as PengaturanAplikasi['sistemPenilaian'],
                  })
                }
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
              >
                {SISTEM_PENILAIAN_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Semester Aktif</span>
              <select
                value={form.semesterAktif}
                onChange={(e) =>
                  setForm({
                    ...form,
                    semesterAktif: e.target.value as PengaturanAplikasi['semesterAktif'],
                  })
                }
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
              >
                {(['Ganjil', 'Genap'] as const).map((semester) => (
                  <option key={semester} value={semester}>
                    {semester} - {sistemAktif.suffix}
                  </option>
                ))}
              </select>
            </label>
          </section>

          <div className="space-y-5">
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-4">
              <div className="-mx-5 border-b border-[var(--border-subtle)] px-5 pb-3">
                <h2 className="text-base font-semibold">Google reCAPTCHA</h2>
              </div>

              <div className="space-y-2 rounded-xl border border-fern-300 bg-fern-50 p-3.5 text-sm leading-relaxed text-fern-900">
                <p>
                  Untuk keamanan aplikasi, aktifkan reCAPTCHA melalui form berikut. Untuk
                  mendapatkan Key dan Secret reCAPTCHA, daftarkan website Anda melalui halaman{' '}
                  <a
                    href="https://www.google.com/recaptcha/admin/create"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold underline underline-offset-2 hover:text-fern-700"
                  >
                    Google reCAPTCHA
                  </a>
                  .
                </p>
                <p>Langkah-langkah pendaftaran Google reCAPTCHA:</p>
                <ol className="list-decimal space-y-0.5 pl-5">
                  <li>Login menggunakan akun Google Anda jika diminta.</li>
                  <li>Klik tombol + untuk mendaftarkan website Anda.</li>
                  <li>Isi Label sesuai keinginan Anda.</li>
                  <li>reCAPTCHA type pilih V2.</li>
                  <li>Isi domain dengan domain website Anda.</li>
                  <li>Checklist TOC Google dan klik Simpan.</li>
                </ol>
              </div>

              <label className="inline-flex min-h-[44px] w-fit cursor-pointer items-center gap-3 text-sm text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={form.recaptchaAktif}
                  onChange={(e) => setForm({ ...form, recaptchaAktif: e.target.checked })}
                  className="h-5 w-5 rounded border border-[var(--border-subtle)] accent-[var(--primary)] cursor-pointer"
                />
                <span>Aktifkan</span>
              </label>

              {form.recaptchaAktif ? (
                <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                  <label className="block space-y-1 text-xs">
                    <span className="font-semibold text-[var(--text-muted)]">
                      Site Key reCAPTCHA *
                    </span>
                    <input
                      required
                      value={form.recaptchaSiteKey}
                      onChange={(e) => setForm({ ...form, recaptchaSiteKey: e.target.value })}
                      placeholder="Site key dari Google reCAPTCHA"
                      autoComplete="off"
                      className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="font-semibold text-[var(--text-muted)]">
                      Secret Key reCAPTCHA *
                    </span>
                    <input
                      required
                      type="password"
                      value={form.recaptchaSecretKey}
                      onChange={(e) => setForm({ ...form, recaptchaSecretKey: e.target.value })}
                      placeholder="Secret key dari Google reCAPTCHA"
                      autoComplete="new-password"
                      className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
                    />
                  </label>
                </div>
              ) : null}
            </section>
          </div>
        </div>

        <div className="flex justify-end border-t border-[var(--border-subtle)] pt-4">
          <button
            type="submit"
            disabled={saveMut.isPending}
            className="min-h-[42px] rounded-xl bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer disabled:opacity-60"
          >
            {saveMut.isPending ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function LembagaMapelView() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const query = useQuery({
    queryKey: ['admin', 'lembaga', 'mapel'],
    queryFn: () => api.listLembagaMapel(),
  });

  const [kurikulumFilter, setKurikulumFilter] = useState<string>(MAPEL_KURIKULUM_OPTIONS[0]);
  const [copySuccess, setCopySuccess] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    kelompok: '',
    induk: '',
    jurusan: 'UMUM',
    nama: '',
    kode: '',
    mapelPilihan: false,
    jjm: 0,
    urutan: 1,
    kurikulum: MAPEL_KURIKULUM_OPTIONS[0] as string,
  });

  const allItems = query.data?.items ?? [];
  const filteredItems = useMemo(
    () =>
      kurikulumFilter
        ? allItems.filter((m) => m.kurikulum === kurikulumFilter)
        : allItems,
    [allItems, kurikulumFilter],
  );

  const openAdd = () => {
    setEditingId(null);
    const nextUrutan =
      filteredItems.reduce((max, item) => Math.max(max, item.urutan), 0) + 1;
    setForm({
      kelompok: '',
      induk: '',
      jurusan: 'UMUM',
      nama: '',
      kode: '',
      mapelPilihan: false,
      jjm: 0,
      urutan: nextUrutan,
      kurikulum: kurikulumFilter || MAPEL_KURIKULUM_OPTIONS[0],
    });
    setModalOpen(true);
  };

  const openEdit = (item: LembagaMapelItem) => {
    setEditingId(item.id);
    setForm({
      kelompok: item.kelompok,
      induk: item.induk,
      jurusan: item.jurusan || 'UMUM',
      nama: item.nama,
      kode: item.kode,
      mapelPilihan: item.mapelPilihan,
      jjm: item.jjm,
      urutan: item.urutan,
      kurikulum: item.kurikulum || MAPEL_KURIKULUM_OPTIONS[0],
    });
    setModalOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        ...form,
        kelompok: form.kelompok || 'Umum',
        jurusan: form.jurusan || 'UMUM',
      };
      return editingId !== null
        ? api.updateLembagaMapel(editingId, payload)
        : api.createLembagaMapel(payload);
    },
    onSuccess: () => {
      setModalOpen(false);
      void qc.invalidateQueries({ queryKey: ['admin', 'lembaga', 'mapel'] });
    },
  });

  const delMut = useMutation({
    mutationFn: (id: number) => api.deleteLembagaMapel(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'lembaga', 'mapel'] }),
  });

  const handleCopyMapel = () => {
    const header = ['Nomor', 'Mata Pelajaran', 'Kelompok', 'Jurusan', 'JJM'];
    const lines = filteredItems.map((m, i) => [
      String(i + 1),
      m.nama,
      m.kelompok,
      m.jurusan || 'UMUM',
      m.jjm > 0 ? String(m.jjm) : '-',
    ]);
    void copyTsv(header, lines).then((ok) => {
      if (!ok) return;
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    });
  };

  const handleExportExcelMapel = () => {
    const header = ['Nomor', 'Mata Pelajaran', 'Kelompok', 'Jurusan', 'JJM'];
    const lines = filteredItems.map((m, i) => [
      String(i + 1),
      m.nama,
      m.kelompok,
      m.jurusan || 'UMUM',
      m.jjm > 0 ? String(m.jjm) : '-',
    ]);
    downloadCsv('mata-pelajaran.csv', header, lines);
  };

  const cols = useMemo<ColumnDef<LembagaMapelItem, unknown>[]>(
    () => [
      {
        id: 'nomor',
        header: 'Nomor',
        enableSorting: false,
        cell: ({ row }) => row.index + 1,
      },
      { accessorKey: 'nama', header: 'Mata Pelajaran' },
      { accessorKey: 'kelompok', header: 'Kelompok' },
      { accessorKey: 'jurusan', header: 'Jurusan' },
      {
        accessorKey: 'jjm',
        header: 'JJM',
        cell: ({ row }) => (row.original.jjm > 0 ? row.original.jjm : '-'),
      },
      {
        id: 'aksi',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <TableRowActions
            label={`Aksi mapel ${row.original.nama}`}
            actions={[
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
                    title: 'Hapus mata pelajaran?',
                    description: `Mata pelajaran "${row.original.nama}" akan dihapus.`,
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
              onClick={() => openEdit(row.original)}
              aria-label={`Edit mapel ${row.original.nama}`}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[var(--primary)] px-2.5 text-xs font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <PencilSimple size={13} aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const yakin = await confirm({
                  title: 'Hapus mata pelajaran?',
                  description: `Mata pelajaran "${row.original.nama}" akan dihapus.`,
                });
                if (yakin) {
                  delMut.mutate(row.original.id);
                }
              }}
              aria-label={`Hapus mapel ${row.original.nama}`}
              title="Hapus"
              disabled={delMut.isPending}
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-md border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
            >
              {delMut.isPending && delMut.variables === row.original.id ? (
                <CircleNotch size={14} weight="bold" className="animate-spin" aria-hidden="true" />
              ) : (
                <Trash size={14} aria-hidden="true" />
              )}
            </button>
          </TableRowActions>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [delMut],
  );

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div>
            <h1 className="text-[13px] font-medium">Mata Pelajaran</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={openAdd}
              className="btn-add inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[var(--success)] px-4 text-sm font-medium text-white hover:opacity-90 cursor-pointer"
            >
              <Plus size={16} weight="bold" aria-hidden="true" />
              <span className="max-sm:sr-only">Tambah</span>
            </button>
          </div>
        </div>

        <label className="block max-w-sm space-y-1.5 text-xs no-print">
          <span className="font-semibold text-[var(--text-muted)]">Kurikulum</span>
          <select
            value={kurikulumFilter}
            onChange={(e) => setKurikulumFilter(e.target.value)}
            className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
          >
            {MAPEL_KURIKULUM_OPTIONS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>

        <DataTable
          data={filteredItems}
          columns={cols}
          searchPlaceholder="Cari mapel atau kelompok..."
          emptyMessage="Belum ada mata pelajaran pada kurikulum ini. Klik + Tambah."
          pageSizeOptions={[10, 25, 50, 100]}
          toolbarLeft={
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={handleCopyMapel}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <Copy size={14} aria-hidden="true" />
                <span>{copySuccess ? 'Disalin!' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <Printer size={14} aria-hidden="true" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcelMapel}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <FileXls size={14} aria-hidden="true" />
                <span>Excel</span>
              </button>
            </div>
          }
        />
      </div>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId !== null ? 'Edit Mapel' : 'Tambah Mapel'}
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            saveMut.mutate();
          }}
          className="space-y-4"
        >
          {saveMut.error ? (
            <p className="text-sm text-[var(--danger)]">{saveMut.error.message}</p>
          ) : null}

          <div className="space-y-3.5">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
              <label htmlFor="mapel-kelompok" className="text-sm font-medium text-[var(--text)]">
                Kelompok
              </label>
              <select
                id="mapel-kelompok"
                required
                value={form.kelompok}
                onChange={(e) => setForm({ ...form, kelompok: e.target.value })}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              >
                <option value="">-Pilih-</option>
                {MAPEL_KELOMPOK_OPTIONS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
              <label htmlFor="mapel-induk" className="text-sm font-medium text-[var(--text)]">
                Induk
              </label>
              <select
                id="mapel-induk"
                value={form.induk}
                onChange={(e) => setForm({ ...form, induk: e.target.value })}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              >
                <option value="">Tanpa Induk</option>
                {filteredItems
                  .filter((m) => m.id !== editingId)
                  .map((m) => (
                    <option key={m.id} value={m.nama}>
                      {m.nama}
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-start sm:gap-4">
              <label htmlFor="mapel-jurusan" className="pt-2.5 text-sm font-medium text-[var(--text)]">
                Jurusan
              </label>
              <div>
                <select
                  id="mapel-jurusan"
                  value={form.jurusan}
                  onChange={(e) => setForm({ ...form, jurusan: e.target.value })}
                  className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                >
                  <option value="">-Pilih-</option>
                  <option value="UMUM">UMUM</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
              <label htmlFor="mapel-nama" className="text-sm font-medium text-[var(--text)]">
                Nama Mapel
              </label>
              <input
                id="mapel-nama"
                required
                placeholder="Nama mapel"
                value={form.nama}
                onChange={(e) => setForm({ ...form, nama: e.target.value })}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
              <label htmlFor="mapel-kode" className="text-sm font-medium text-[var(--text)]">
                Nama Singkat
              </label>
              <input
                id="mapel-kode"
                required
                maxLength={5}
                placeholder="Maksimal 5 karakter"
                value={form.kode}
                onChange={(e) => setForm({ ...form, kode: e.target.value.toUpperCase() })}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              />
            </div>

            <div className="space-y-1">
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
                <label htmlFor="mapel-pilihan" className="text-sm font-medium text-[var(--text)]">
                  Mapel Pilihan
                </label>
                <input
                  id="mapel-pilihan"
                  type="checkbox"
                  checked={form.mapelPilihan}
                  onChange={(e) => setForm({ ...form, mapelPilihan: e.target.checked })}
                  className="h-5 w-5 rounded border border-[var(--border-subtle)] accent-[var(--primary)] cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
              <label htmlFor="mapel-jjm" className="text-sm font-medium text-[var(--text)]">
                Jumlah Jam
              </label>
              <input
                id="mapel-jjm"
                type="number"
                min={0}
                max={40}
                placeholder="Jumlah Jam Perminggu Standar KMA"
                value={form.jjm}
                onChange={(e) => setForm({ ...form, jjm: Number(e.target.value) })}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              />
            </div>
          </div>

          <div className="-mx-4 flex flex-wrap justify-end gap-2 border-t border-[var(--border-subtle)] px-4 pt-3 sm:-mx-6 sm:px-6">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saveMut.isPending}
              className="min-h-[42px] rounded-xl bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              {saveMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

const HURUF_PARALEL = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const;
const ANGKA_PARALEL = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] as const;

export function LembagaKelasView() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const query = useQuery({
    queryKey: ['admin', 'lembaga', 'kelas'],
    queryFn: () => api.listLembagaKelas(),
  });
  const guruQuery = useQuery({
    queryKey: ['admin', 'daftar-guru'],
    queryFn: () => api.listDaftarGuru(),
  });

  const [tingkatFilter, setTingkatFilter] = useState<'' | 'VII' | 'VIII' | 'IX'>('');
  const [copySuccess, setCopySuccess] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    tingkat: 'VII' as 'VII' | 'VIII' | 'IX',
    kurikulum: KURIKULUM_OPTIONS[0] as string,
    jenisNamaKelas: 'Huruf' as 'Huruf' | 'Angka',
    paralel: 'A',
    namaAlias: '',
    waliKelas: '',
    jurusan: 'UMUM',
    jenis: 'Paket',
  });

  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkForm, setBulkForm] = useState({
    tingkat: 'VII' as 'VII' | 'VIII' | 'IX',
    kurikulum: KURIKULUM_OPTIONS[0] as string,
    jenisNamaKelas: 'Huruf' as 'Huruf' | 'Angka',
    mulaiDari: 'A',
    jumlahKelas: 2,
  });

  const openAdd = () => {
    setEditingId(null);
    setForm({
      tingkat: tingkatFilter || 'VII',
      kurikulum: KURIKULUM_OPTIONS[0],
      jenisNamaKelas: 'Huruf',
      paralel: '',
      namaAlias: '',
      waliKelas: '',
      jurusan: 'UMUM',
      jenis: 'Paket',
    });
    setModalOpen(true);
  };

  const openEdit = (item: LembagaKelasItem) => {
    setEditingId(item.id);
    const parts = item.nama.split(/[-.]/);
    const paralelPart = parts.length > 1 ? parts.slice(1).join('-') : '';
    setForm({
      tingkat: item.tingkat,
      kurikulum: item.kurikulum || KURIKULUM_OPTIONS[0],
      jenisNamaKelas: item.jenisNamaKelas === 'Angka' ? 'Angka' : 'Huruf',
      paralel: paralelPart,
      namaAlias: item.namaAlias || '',
      waliKelas: item.waliKelas || '',
      jurusan: item.jurusan || 'UMUM',
      jenis: item.jenis || 'Paket',
    });
    setModalOpen(true);
  };

  const openBulk = () => {
    setBulkForm({
      tingkat: tingkatFilter || 'VII',
      kurikulum: KURIKULUM_OPTIONS[0],
      jenisNamaKelas: 'Huruf',
      mulaiDari: 'A',
      jumlahKelas: 2,
    });
    setBulkModalOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const generatedName = form.paralel ? `${form.tingkat}-${form.paralel}` : form.tingkat;
      const payload = {
        tingkat: form.tingkat,
        nama: generatedName,
        namaAlias: form.namaAlias,
        waliKelas: form.waliKelas,
        jurusan: form.jurusan,
        jenis: form.jenis,
        kurikulum: form.kurikulum,
        jenisNamaKelas: form.jenisNamaKelas,
      };
      return editingId !== null
        ? api.updateLembagaKelas(editingId, payload)
        : api.createLembagaKelas(payload);
    },
    onSuccess: () => {
      setModalOpen(false);
      void qc.invalidateQueries({ queryKey: ['admin', 'lembaga', 'kelas'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'daftar-guru'] });
    },
  });

  const bulkMut = useMutation({
    mutationFn: () => api.bulkCreateLembagaKelas(bulkForm),
    onSuccess: () => {
      setBulkModalOpen(false);
      void qc.invalidateQueries({ queryKey: ['admin', 'lembaga', 'kelas'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'daftar-guru'] });
    },
  });

  const delMut = useMutation({
    mutationFn: (id: number) => api.deleteLembagaKelas(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'lembaga', 'kelas'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'daftar-guru'] });
    },
  });

  const allItems = query.data?.items ?? [];
  const filteredItems = useMemo(
    () => (tingkatFilter ? allItems.filter((k) => k.tingkat === tingkatFilter) : allItems),
    [allItems, tingkatFilter],
  );

  const teacherOptions = useMemo(() => {
    const list = guruQuery.data?.items ?? [];
    return list.filter((g) => g.status === 'Aktif').map((g) => g.nama);
  }, [guruQuery.data?.items]);

  const handleCopyKelas = () => {
    const header = ['No', 'Nama Kelas', 'Jumlah Siswa', 'Wali Kelas', 'Tingkat', 'Jurusan', 'Jenis', 'Kurikulum'];
    const lines = filteredItems.map((k, i) => [
      String(i + 1),
      k.namaAlias || k.nama,
      String(k.jumlahSiswa),
      k.waliKelas || '-',
      k.tingkat,
      k.jurusan || 'UMUM',
      k.jenis || 'Paket',
      k.kurikulum || 'Kurmer',
    ]);
    void copyTsv(header, lines).then((ok) => {
      if (!ok) return;
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    });
  };

  const handleExportExcelKelas = () => {
    const header = ['No', 'Nama Kelas', 'Jumlah Siswa', 'Wali Kelas', 'Tingkat', 'Jurusan', 'Jenis', 'Kurikulum'];
    const lines = filteredItems.map((k, i) => [
      String(i + 1),
      k.namaAlias || k.nama,
      String(k.jumlahSiswa),
      k.waliKelas || '-',
      k.tingkat,
      k.jurusan || 'UMUM',
      k.jenis || 'Paket',
      k.kurikulum || 'Kurmer',
    ]);
    downloadCsv('data-kelas.csv', header, lines);
  };

  const cols = useMemo<ColumnDef<LembagaKelasItem, unknown>[]>(
    () => [
      {
        id: 'no',
        header: 'No',
        enableSorting: false,
        cell: ({ row }) => row.index + 1,
      },
      {
        accessorKey: 'nama',
        header: 'Nama Kelas',
        cell: ({ row }) => row.original.namaAlias || row.original.nama,
      },
      {
        accessorKey: 'jumlahSiswa',
        header: 'Jumlah Siswa',
      },
      {
        accessorKey: 'waliKelas',
        header: 'Wali Kelas',
        cell: ({ row }) => row.original.waliKelas || '',
      },
      { accessorKey: 'tingkat', header: 'Tingkat' },
      { accessorKey: 'jurusan', header: 'Jurusan' },
      { accessorKey: 'jenis', header: 'Jenis' },
      { accessorKey: 'kurikulum', header: 'Kurikulum' },
      {
        id: 'aksi',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <TableRowActions
            label={`Aksi kelas ${row.original.nama}`}
            actions={[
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
                    title: 'Hapus kelas?',
                    description: `Kelas "${row.original.nama}" akan dihapus dari daftar kelas.`,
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
              onClick={() => openEdit(row.original)}
              aria-label={`Edit kelas ${row.original.nama}`}
              title="Edit kelas"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[var(--success)] px-2.5 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
            >
              <PencilSimple size={13} aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const yakin = await confirm({
                  title: 'Hapus kelas?',
                  description: `Kelas "${row.original.nama}" akan dihapus dari daftar kelas.`,
                });
                if (yakin) {
                  delMut.mutate(row.original.id);
                }
              }}
              aria-label={`Hapus kelas ${row.original.nama}`}
              disabled={delMut.isPending}
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-md border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
            >
              {delMut.isPending && delMut.variables === row.original.id ? (
                <CircleNotch size={14} weight="bold" className="animate-spin" aria-hidden="true" />
              ) : (
                <Trash size={14} aria-hidden="true" />
              )}
            </button>
          </TableRowActions>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [delMut],
  );

  const paralelOptions = form.jenisNamaKelas === 'Angka' ? ANGKA_PARALEL : HURUF_PARALEL;
  const bulkMulaiOptions = bulkForm.jenisNamaKelas === 'Angka' ? ANGKA_PARALEL : HURUF_PARALEL;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div>
            <h1 className="text-[13px] font-medium">Data Kelas</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={openAdd}
              className="btn-add inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <Plus size={16} weight="bold" aria-hidden="true" />
              <span className="max-sm:sr-only">Tambah</span>
            </button>
            <button
              type="button"
              onClick={openBulk}
              className="btn-add inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[var(--success)] px-4 text-sm font-medium text-white hover:opacity-90 cursor-pointer"
            >
              <Plus size={16} weight="bold" aria-hidden="true" />
              <span className="max-sm:sr-only">Tambah Sekaligus</span>
            </button>
          </div>
        </div>

        <label className="block max-w-sm space-y-1.5 text-xs no-print">
          <span className="font-semibold text-[var(--text-muted)]">Tingkat</span>
          <select
            value={tingkatFilter}
            onChange={(e) => setTingkatFilter(e.target.value as '' | 'VII' | 'VIII' | 'IX')}
            className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
          >
            <option value="">--Pilih--</option>
            <option value="VII">VII</option>
            <option value="VIII">VIII</option>
            <option value="IX">IX</option>
          </select>
        </label>

        <DataTable
          data={filteredItems}
          columns={cols}
          searchPlaceholder="Cari kelas atau wali kelas..."
          emptyMessage="Belum ada data kelas tersimpan."
          pageSizeOptions={[10, 25, 50, 100]}
          toolbarLeft={
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={handleCopyKelas}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <Copy size={14} aria-hidden="true" />
                <span>{copySuccess ? 'Disalin!' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <Printer size={14} aria-hidden="true" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcelKelas}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <FileXls size={14} aria-hidden="true" />
                <span>Excel</span>
              </button>
            </div>
          }
        />
      </div>

      {/* Modal Tambah / Edit Kelas */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId !== null ? 'Edit Kelas' : 'Tambah Kelas'}
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            saveMut.mutate();
          }}
          className="space-y-4"
        >
          {saveMut.error ? (
            <p className="text-sm text-[var(--danger)]">{saveMut.error.message}</p>
          ) : null}

          <div className="space-y-3.5">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
              <label htmlFor="kelas-tingkat" className="text-sm font-medium text-[var(--text)]">
                Tingkat/Kelas
              </label>
              <select
                id="kelas-tingkat"
                required
                value={form.tingkat}
                onChange={(e) =>
                  setForm({ ...form, tingkat: e.target.value as 'VII' | 'VIII' | 'IX' })
                }
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              >
                <option value="VII">VII</option>
                <option value="VIII">VIII</option>
                <option value="IX">IX</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
              <label htmlFor="kelas-kurikulum" className="text-sm font-medium text-[var(--text)]">
                Kurikulum
              </label>
              <select
                id="kelas-kurikulum"
                required
                value={form.kurikulum}
                onChange={(e) => setForm({ ...form, kurikulum: e.target.value })}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              >
                {KURIKULUM_OPTIONS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
              <label htmlFor="kelas-jenis-nama" className="text-sm font-medium text-[var(--text)]">
                Jenis Nama Kelas
              </label>
              <select
                id="kelas-jenis-nama"
                value={form.jenisNamaKelas}
                onChange={(e) =>
                  setForm({
                    ...form,
                    jenisNamaKelas: e.target.value as 'Huruf' | 'Angka',
                    paralel: '',
                  })
                }
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              >
                {JENIS_NAMA_KELAS_OPTIONS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-start sm:gap-4">
              <label htmlFor="kelas-paralel" className="pt-2.5 text-sm font-medium text-[var(--text)]">
                Nama kelas
              </label>
              <div>
                <select
                  id="kelas-paralel"
                  value={form.paralel}
                  onChange={(e) => setForm({ ...form, paralel: e.target.value })}
                  className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                >
                  <option value="">-Pilih-</option>
                  {paralelOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {form.tingkat}-{opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-start sm:gap-4">
              <label htmlFor="kelas-alias" className="pt-2.5 text-sm font-medium text-[var(--text)]">
                Nama Alias
              </label>
              <div>
                <input
                  id="kelas-alias"
                  value={form.namaAlias}
                  onChange={(e) => setForm({ ...form, namaAlias: e.target.value })}
                  className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
              <label htmlFor="kelas-wali" className="text-sm font-medium text-[var(--text)]">
                Nama Walikelas
              </label>
              <select
                id="kelas-wali"
                value={form.waliKelas}
                onChange={(e) => setForm({ ...form, waliKelas: e.target.value })}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              >
                <option value="">-Pilih-</option>
                {teacherOptions.map((nama) => (
                  <option key={nama} value={nama}>
                    {nama}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="-mx-4 flex flex-wrap justify-end gap-2 border-t border-[var(--border-subtle)] px-4 pt-3 sm:-mx-6 sm:px-6">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saveMut.isPending}
              className="min-h-[42px] rounded-xl bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              {saveMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Tambah Sekaligus */}
      <ModalDialog
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title="Tambah Kelas"
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            bulkMut.mutate();
          }}
          className="space-y-4"
        >
          {bulkMut.error ? (
            <p className="text-sm text-[var(--danger)]">{bulkMut.error.message}</p>
          ) : null}

          <div className="space-y-3.5">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
              <label htmlFor="bulk-tingkat" className="text-sm font-medium text-[var(--text)]">
                Tingkat/Kelas
              </label>
              <select
                id="bulk-tingkat"
                required
                value={bulkForm.tingkat}
                onChange={(e) =>
                  setBulkForm({ ...bulkForm, tingkat: e.target.value as 'VII' | 'VIII' | 'IX' })
                }
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              >
                <option value="VII">VII</option>
                <option value="VIII">VIII</option>
                <option value="IX">IX</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
              <label htmlFor="bulk-kurikulum" className="text-sm font-medium text-[var(--text)]">
                Kurikulum
              </label>
              <select
                id="bulk-kurikulum"
                required
                value={bulkForm.kurikulum}
                onChange={(e) => setBulkForm({ ...bulkForm, kurikulum: e.target.value })}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              >
                {KURIKULUM_OPTIONS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
              <label htmlFor="bulk-jenis-nama" className="text-sm font-medium text-[var(--text)]">
                Jenis Nama Kelas
              </label>
              <select
                id="bulk-jenis-nama"
                value={bulkForm.jenisNamaKelas}
                onChange={(e) => {
                  const nextJenis = e.target.value as 'Huruf' | 'Angka';
                  setBulkForm({
                    ...bulkForm,
                    jenisNamaKelas: nextJenis,
                    mulaiDari: nextJenis === 'Angka' ? '1' : 'A',
                  });
                }}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              >
                {JENIS_NAMA_KELAS_OPTIONS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
              <label htmlFor="bulk-mulai" className="text-sm font-medium text-[var(--text)]">
                Mulai dari
              </label>
              <select
                id="bulk-mulai"
                value={bulkForm.mulaiDari}
                onChange={(e) => setBulkForm({ ...bulkForm, mulaiDari: e.target.value })}
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              >
                {bulkMulaiOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:items-center sm:gap-4">
              <label htmlFor="bulk-jumlah" className="text-sm font-medium text-[var(--text)]">
                Jumlah Kelas
              </label>
              <input
                id="bulk-jumlah"
                type="number"
                min={1}
                max={15}
                required
                value={bulkForm.jumlahKelas}
                onChange={(e) =>
                  setBulkForm({ ...bulkForm, jumlahKelas: Number(e.target.value) })
                }
                className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              />
            </div>
          </div>

          <div className="-mx-4 flex flex-wrap justify-end gap-2 border-t border-[var(--border-subtle)] px-4 pt-3 sm:-mx-6 sm:px-6">
            <button
              type="button"
              onClick={() => setBulkModalOpen(false)}
              className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={bulkMut.isPending}
              className="min-h-[42px] rounded-xl bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              {bulkMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

