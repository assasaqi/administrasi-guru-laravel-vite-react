import {
  PEKAN_OPTIONS,
  SEMESTER_MONTHS,
  type ProgramItem,
  type UserSession,
} from '@madrasah/shared';
import { CircleNotch, PencilSimple, Plus, Printer, Trash } from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { useJadwalGuru, useLembagaProfil, withCurrentOption } from '../lib/useLembagaData';
import { useConfirm } from './ConfirmDialog';
import { ModalDialog } from './ModalDialog';
import { PrintKop, PrintSignature } from './PerangkatShared';
import { TableRowActions } from './TableRowActions';

type ProgramJenis = 'prota' | 'prosem';

interface ProgramForm {
  elemen: string;
  tujuanPembelajaran: string;
  materiPokok: string;
  alokasiJp: number;
  /** Semester penempatan baris pada Prota. */
  semesterItem: 'Ganjil' | 'Genap' | '';
  distribusi: Record<string, number[]>;
  keterangan: string;
}

const EMPTY_FORM: ProgramForm = {
  elemen: '',
  tujuanPembelajaran: '',
  materiPokok: '',
  alokasiJp: 2,
  semesterItem: 'Ganjil',
  distribusi: {},
  keterangan: '',
};

function todayIndo(): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

/**
 * Halaman Program Tahunan & Program Semester dengan format dokumen kurikulum
 * (identitas, tabel tujuan pembelajaran, kop, dan kolom tanda tangan).
 */
export function ProgramView({ jenis, user }: { jenis: ProgramJenis; user: UserSession }) {
  const isProsem = jenis === 'prosem';
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { profil, tahunPelajaranAktif, semesterAktif, tahunOptions } = useLembagaProfil();
  const {
    mapelOptions,
    kelasOptionsFor,
    defaultMapelFor,
    isLoading: isJadwalLoading,
  } = useJadwalGuru(user);

  // Master mapel hanya untuk info JJM (beban JP/pekan); pilihan filter dari jadwal.
  const mapelQuery = useQuery({
    queryKey: ['lembaga', 'mapel', 'public'],
    queryFn: () => api.listPublicLembagaMapel(),
    staleTime: 5 * 60 * 1000,
  });
  const masterMapel = useMemo(() => mapelQuery.data?.items ?? [], [mapelQuery.data?.items]);

  const [tahun, setTahun] = useState(tahunPelajaranAktif);
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>(semesterAktif);
  const [mapel, setMapel] = useState('');
  const [kelas, setKelas] = useState('');

  useEffect(() => setTahun(tahunPelajaranAktif), [tahunPelajaranAktif]);
  useEffect(() => setSemester(semesterAktif), [semesterAktif]);
  useEffect(() => {
    setMapel((prev) => {
      if (prev && mapelOptions.includes(prev)) return prev;
      return defaultMapelFor(user.mapel);
    });
  }, [mapelOptions, defaultMapelFor, user.mapel]);

  const kelasOptions = useMemo(() => kelasOptionsFor(mapel), [kelasOptionsFor, mapel]);
  useEffect(() => {
    setKelas((prev) => (prev && kelasOptions.includes(prev) ? prev : kelasOptions[0] ?? ''));
  }, [kelasOptions]);

  const programQuery = useQuery({
    queryKey: ['program', jenis, tahun, semester, mapel, kelas],
    queryFn: () =>
      api.getProgram({
        jenis,
        tahunPelajaran: tahun,
        semester: isProsem ? semester : '',
        mapel,
        kelas,
      }),
    enabled: Boolean(tahun && mapel && kelas),
  });

  const items = useMemo(() => programQuery.data?.items ?? [], [programQuery.data?.items]);
  const mapelInfo = useMemo(
    () => masterMapel.find((item) => item.nama.toLowerCase() === mapel.trim().toLowerCase()),
    [masterMapel, mapel],
  );

  const totalJp = useMemo(() => items.reduce((sum, item) => sum + item.alokasiJp, 0), [items]);
  const ganjilJp = useMemo(
    () =>
      items
        .filter((item) => item.semesterItem === 'Ganjil')
        .reduce((sum, item) => sum + item.alokasiJp, 0),
    [items],
  );
  const genapJp = useMemo(
    () =>
      items
        .filter((item) => item.semesterItem === 'Genap')
        .reduce((sum, item) => sum + item.alokasiJp, 0),
    [items],
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProgramItem | null>(null);
  const [form, setForm] = useState<ProgramForm>(EMPTY_FORM);

  const openAdd = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      alokasiJp: mapelInfo && mapelInfo.jjm > 0 ? mapelInfo.jjm : 2,
    });
    saveMut.reset();
    setModalOpen(true);
  };

  const openEdit = (item: ProgramItem) => {
    setEditing(item);
    setForm({
      elemen: item.elemen,
      tujuanPembelajaran: item.tujuanPembelajaran,
      materiPokok: item.materiPokok,
      alokasiJp: item.alokasiJp,
      semesterItem:
        item.semesterItem === 'Genap' ? 'Genap' : item.semesterItem === 'Ganjil' ? 'Ganjil' : '',
      distribusi: { ...(item.distribusi ?? {}) },
      keterangan: item.keterangan,
    });
    saveMut.reset();
    setModalOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const distribusi = isProsem ? form.distribusi : {};

      if (editing) {
        return api.updateProgramItem(editing.id, { ...form, distribusi });
      }

      return api.createProgramItem({
        jenis,
        tahunPelajaran: tahun,
        semester: isProsem ? semester : '',
        mapel,
        kelas,
        ...form,
        distribusi,
      });
    },
    onSuccess: () => {
      setModalOpen(false);
      void qc.invalidateQueries({ queryKey: ['program'] });
    },
  });

  const delMut = useMutation({
    mutationFn: (id: number) => api.deleteProgramItem(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['program'] });
    },
  });

  const togglePekan = (bulan: string, pekan: number) => {
    setForm((prev) => {
      const current = prev.distribusi[bulan] ?? [];
      const next = current.includes(pekan)
        ? current.filter((week) => week !== pekan)
        : [...current, pekan].sort((a, b) => a - b);

      return { ...prev, distribusi: { ...prev.distribusi, [bulan]: next } };
    });
  };

  const months = isProsem ? SEMESTER_MONTHS[semester] : [];
  const programTitle = isProsem ? 'Program Semester' : 'Program Tahunan';
  const programShort = isProsem ? 'Prosem' : 'Prota';

  return (
    <div className="space-y-5">
      {isProsem ? (
        // Matriks Prosem butuh kertas mendatar agar seluruh pekan terbaca.
        <style>{'@media print { @page { size: A4 landscape; margin: 10mm; } }'}</style>
      ) : null}

      <div className="no-print">
        <h1 className="text-[13px] font-medium">
          {programTitle} ({programShort})
        </h1>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-start">
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          <select
            aria-label="Tahun Pelajaran"
            title="Tahun Pelajaran"
            value={tahun}
            onChange={(e) => setTahun(e.target.value)}
            className="filter-select select-tahun-semester min-h-[44px]"
          >
            {withCurrentOption(tahunOptions, tahun).map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>

          {isProsem ? (
            <select
              aria-label="Semester"
              title="Semester"
              value={semester}
              onChange={(e) => setSemester(e.target.value as 'Ganjil' | 'Genap')}
              className="filter-select select-tahun-semester min-h-[44px]"
            >
              <option value="Ganjil">Ganjil (Jul–Des)</option>
              <option value="Genap">Genap (Jan–Jun)</option>
            </select>
          ) : null}

          <select
            aria-label="Mata Pelajaran"
            title="Mata Pelajaran"
            value={mapel}
            onChange={(e) => setMapel(e.target.value)}
            disabled={mapelOptions.length === 0}
            className="filter-select min-h-[44px] disabled:opacity-60"
          >
            {mapelOptions.length === 0 ? (
              <option value="">
                {isJadwalLoading ? 'Memuat jadwal mengajar...' : 'Belum ada jadwal mengajar'}
              </option>
            ) : (
              withCurrentOption(mapelOptions, mapel).map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))
            )}
          </select>

          <select
            aria-label="Kelas"
            title="Kelas"
            value={kelas}
            onChange={(e) => setKelas(e.target.value)}
            disabled={kelasOptions.length === 0}
            className="filter-select min-h-[44px] disabled:opacity-60"
          >
            {kelasOptions.length === 0 ? (
              <option value="">
                {isJadwalLoading ? 'Memuat jadwal mengajar...' : 'Belum ada kelas di jadwal'}
              </option>
            ) : (
              withCurrentOption(kelasOptions, kelas).map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))
            )}
          </select>

          {!isJadwalLoading && mapelOptions.length === 0 ? (
            <span className="text-xs text-[var(--text-muted)]">
              Pilihan mata pelajaran & kelas mengikuti Jadwal Mengajar pada periode aktif. Minta
              admin mengatur jadwal terlebih dahulu.
            </span>
          ) : null}

          {mapelInfo && mapelInfo.jjm > 0 ? (
            <span className="rounded-full bg-[var(--nav-active-bg)] px-3 py-1 text-[11px] font-semibold text-[var(--nav-active-text)]">
              JJM {mapelInfo.jjm} JP/pekan
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-action-icon inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
          >
            <Printer size={16} aria-hidden="true" />
            <span className="max-sm:sr-only">Cetak</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            disabled={!mapel || !kelas}
            className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-60 cursor-pointer"
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span className="max-sm:sr-only">Tambah Tujuan</span>
          </button>
        </div>
      </div>

      {programQuery.error ? (
        <p className="no-print rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
          {programQuery.error.message}
        </p>
      ) : null}

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] sm:p-5 print:rounded-none print:border-0 print:bg-transparent print:p-0 print:shadow-none">
        <PrintKop
          profil={profil}
          title={`${programTitle}${isProsem ? ` Semester ${semester}` : ''}`}
          subtitle={`Tahun Pelajaran ${tahun}`}
        />

        <div className="mb-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-4">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <dt className="text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Madrasah
              </dt>
              <dd className="font-medium text-[var(--text)]">{profil?.namaMadrasah || '-'}</dd>
            </div>
            <div>
              <dt className="text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Guru
              </dt>
              <dd className="font-medium text-[var(--text)]">{user.nama}</dd>
            </div>
            <div>
              <dt className="text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Mata Pelajaran
              </dt>
              <dd className="font-medium text-[var(--text)]">{mapel || '-'}</dd>
            </div>
            <div>
              <dt className="text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Kelas
              </dt>
              <dd className="font-medium text-[var(--text)]">{kelas || '-'}</dd>
            </div>
            <div>
              <dt className="text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Tahun Pelajaran
              </dt>
              <dd className="font-medium text-[var(--text)]">{tahun}</dd>
            </div>
            <div>
              <dt className="text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Fase / Semester
              </dt>
              <dd className="font-medium text-[var(--text)]">
                Fase D{isProsem ? ` — ${semester}` : ''}
              </dd>
            </div>
          </dl>
        </div>

        {programQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-[var(--text-muted)]">
            <CircleNotch size={18} weight="bold" className="animate-spin" aria-hidden="true" />
            Memuat program...
          </div>
        ) : isProsem ? (
          <div className="table-wrapper rounded-lg border border-[var(--border-subtle)]">
            <table className="program-matrix w-full min-w-[880px] border-collapse text-left text-[10px] sm:text-xs">
              <thead className="bg-[var(--surface-muted)] text-[13px] font-normal text-[var(--text-muted)]">
                <tr>
                  <th rowSpan={2} className="w-8 border border-[var(--border-subtle)] px-1 py-2 text-center">
                    No
                  </th>
                  <th rowSpan={2} className="w-24 border border-[var(--border-subtle)] px-2 py-2">
                    Elemen
                  </th>
                  <th rowSpan={2} className="border border-[var(--border-subtle)] px-2 py-2">
                    Tujuan Pembelajaran
                  </th>
                  <th rowSpan={2} className="w-32 border border-[var(--border-subtle)] px-2 py-2">
                    Materi Pokok
                  </th>
                  <th rowSpan={2} className="w-12 border border-[var(--border-subtle)] px-1 py-2 text-center">
                    JP
                  </th>
                  {months.map((bulan) => (
                    <th
                      key={bulan}
                      colSpan={PEKAN_OPTIONS.length}
                      className="border border-[var(--border-subtle)] px-1 py-1.5 text-center"
                    >
                      {bulan}
                    </th>
                  ))}
                  <th rowSpan={2} className="w-24 border border-[var(--border-subtle)] px-2 py-2">
                    Keterangan
                  </th>
                  <th
                    rowSpan={2}
                    className="no-print w-10 border border-[var(--border-subtle)] px-1 py-2 text-center"
                  >
                    Aksi
                  </th>
                </tr>
                <tr>
                  {months.map((bulan) =>
                    PEKAN_OPTIONS.map((pekan) => (
                      <th
                        key={`${bulan}-${pekan}`}
                        className="w-6 border border-[var(--border-subtle)] px-0.5 py-1 text-center font-medium"
                      >
                        {pekan}
                      </th>
                    )),
                  )}
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6 + months.length * PEKAN_OPTIONS.length}
                      className="px-3 py-8 text-center text-[11px] text-[var(--text-muted)]"
                    >
                      Belum ada tujuan pembelajaran untuk {mapel || 'mapel ini'} kelas {kelas || '-'}.
                      Klik “Tambah Tujuan” untuk mulai menyusun Program Semester.
                    </td>
                  </tr>
                ) : (
                  items.map((item, index) => (
                    <tr key={item.id} className="align-top hover:bg-[var(--surface-muted)]/70">
                      <td className="border border-[var(--border-subtle)] px-1 py-1.5 text-center">
                        {index + 1}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-2 py-1.5">
                        {item.elemen || '-'}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-2 py-1.5 font-medium">
                        {item.tujuanPembelajaran}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-2 py-1.5">
                        {item.materiPokok || '-'}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-1 py-1.5 text-center font-normal">
                        {item.alokasiJp}
                      </td>
                      {months.map((bulan) =>
                        PEKAN_OPTIONS.map((pekan) => (
                          <td
                            key={`${item.id}-${bulan}-${pekan}`}
                            className="border border-[var(--border-subtle)] px-0.5 py-1.5 text-center text-[var(--primary)]"
                          >
                            {(item.distribusi[bulan] ?? []).includes(pekan) ? '✓' : ''}
                          </td>
                        )),
                      )}
                      <td className="border border-[var(--border-subtle)] px-2 py-1.5">
                        {item.keterangan || '-'}
                      </td>
                      <td className="no-print border border-[var(--border-subtle)] px-1 py-1.5 text-center">
                        <TableRowActions
                          label={`Aksi ${item.tujuanPembelajaran}`}
                          actions={[
                            {
                              label: 'Edit',
                              icon: <PencilSimple size={15} aria-hidden="true" />,
                              onSelect: () => openEdit(item),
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
                                  title: 'Hapus tujuan pembelajaran?',
                                  description: `“${item.tujuanPembelajaran}” akan dihapus dari Program Semester.`,
                                });
                                if (yakin) delMut.mutate(item.id);
                              },
                            },
                          ]}
                        >
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            aria-label={`Edit ${item.tujuanPembelajaran}`}
                            title="Edit"
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 text-[11px] font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                          >
                            <PencilSimple size={13} aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const yakin = await confirm({
                                title: 'Hapus tujuan pembelajaran?',
                                description: `“${item.tujuanPembelajaran}” akan dihapus dari Program Semester.`,
                              });
                              if (yakin) delMut.mutate(item.id);
                            }}
                            aria-label={`Hapus ${item.tujuanPembelajaran}`}
                            title="Hapus"
                            disabled={delMut.isPending}
                            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-md border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
                          >
                            {delMut.isPending && delMut.variables === item.id ? (
                              <CircleNotch
                                size={13}
                                weight="bold"
                                className="animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Trash size={13} aria-hidden="true" />
                            )}
                          </button>
                        </TableRowActions>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {items.length > 0 ? (
                <tfoot className="bg-[var(--surface-muted)] font-semibold text-[var(--text)]">
                  <tr>
                    <td
                      colSpan={4}
                      className="border border-[var(--border-subtle)] px-2 py-2 text-right"
                    >
                      Jumlah
                    </td>
                    <td className="border border-[var(--border-subtle)] px-1 py-2 text-center text-[var(--primary)]">
                      {totalJp}
                    </td>
                    <td
                      colSpan={months.length * PEKAN_OPTIONS.length + 1}
                      className="border border-[var(--border-subtle)] px-2 py-2 text-[var(--text-muted)]"
                    >
                      Total alokasi {totalJp} JP
                      {mapelInfo && mapelInfo.jjm > 0
                        ? ` · JJM ${mapelInfo.jjm} JP/pekan`
                        : ''}
                    </td>
                    <td className="no-print border border-[var(--border-subtle)] px-1 py-2" />
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        ) : (
          <div className="table-wrapper rounded-lg border border-[var(--border-subtle)]">
            <table className="w-full border-collapse text-left text-[10px] sm:text-xs">
              <thead className="bg-[var(--surface-muted)] text-[13px] font-normal text-[var(--text-muted)]">
                <tr>
                  <th className="w-9 border border-[var(--border-subtle)] px-1 py-2 text-center">No</th>
                  <th className="w-28 border border-[var(--border-subtle)] px-2 py-2">Elemen</th>
                  <th className="border border-[var(--border-subtle)] px-2 py-2">Tujuan Pembelajaran</th>
                  <th className="w-36 border border-[var(--border-subtle)] px-2 py-2">Materi Pokok</th>
                  <th className="w-20 border border-[var(--border-subtle)] px-2 py-2 text-center">
                    Semester
                  </th>
                  <th className="w-16 border border-[var(--border-subtle)] px-2 py-2 text-center">
                    Alokasi JP
                  </th>
                  <th className="w-28 border border-[var(--border-subtle)] px-2 py-2">Keterangan</th>
                  <th className="no-print w-10 border border-[var(--border-subtle)] px-1 py-2 text-center">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-3 py-8 text-center text-[11px] text-[var(--text-muted)]"
                    >
                      Belum ada tujuan pembelajaran untuk {mapel || 'mapel ini'} kelas {kelas || '-'}.
                      Klik “Tambah Tujuan” untuk mulai menyusun Program Tahunan.
                    </td>
                  </tr>
                ) : (
                  items.map((item, index) => (
                    <tr key={item.id} className="align-top hover:bg-[var(--surface-muted)]/70">
                      <td className="border border-[var(--border-subtle)] px-1 py-2 text-center">
                        {index + 1}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-2 py-2">
                        {item.elemen || '-'}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-2 py-2 font-medium">
                        {item.tujuanPembelajaran}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-2 py-2">
                        {item.materiPokok || '-'}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-2 py-2 text-center">
                        {item.semesterItem || '-'}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-2 py-2 text-center font-normal">
                        {item.alokasiJp}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-2 py-2">
                        {item.keterangan || '-'}
                      </td>
                      <td className="no-print border border-[var(--border-subtle)] px-1 py-2 text-center">
                        <TableRowActions
                          label={`Aksi ${item.tujuanPembelajaran}`}
                          actions={[
                            {
                              label: 'Edit',
                              icon: <PencilSimple size={15} aria-hidden="true" />,
                              onSelect: () => openEdit(item),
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
                                  title: 'Hapus tujuan pembelajaran?',
                                  description: `“${item.tujuanPembelajaran}” akan dihapus dari Program Tahunan.`,
                                });
                                if (yakin) delMut.mutate(item.id);
                              },
                            },
                          ]}
                        >
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            aria-label={`Edit ${item.tujuanPembelajaran}`}
                            title="Edit"
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 text-[11px] font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                          >
                            <PencilSimple size={13} aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const yakin = await confirm({
                                title: 'Hapus tujuan pembelajaran?',
                                description: `“${item.tujuanPembelajaran}” akan dihapus dari Program Tahunan.`,
                              });
                              if (yakin) delMut.mutate(item.id);
                            }}
                            aria-label={`Hapus ${item.tujuanPembelajaran}`}
                            title="Hapus"
                            disabled={delMut.isPending}
                            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-md border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
                          >
                            {delMut.isPending && delMut.variables === item.id ? (
                              <CircleNotch
                                size={13}
                                weight="bold"
                                className="animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Trash size={13} aria-hidden="true" />
                            )}
                          </button>
                        </TableRowActions>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {items.length > 0 ? (
                <tfoot className="bg-[var(--surface-muted)] font-semibold text-[var(--text)]">
                  <tr>
                    <td
                      colSpan={5}
                      className="border border-[var(--border-subtle)] px-2 py-2 text-right"
                    >
                      Jumlah
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2 text-center text-[var(--primary)]">
                      {totalJp}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2 text-[var(--text-muted)]">
                      Ganjil {ganjilJp} JP · Genap {genapJp} JP
                    </td>
                    <td className="no-print border border-[var(--border-subtle)] px-1 py-2" />
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        )}

        <PrintSignature profil={profil} user={user} />
      </section>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? `Edit Tujuan — ${programTitle}`
            : `Tambah Tujuan — ${programTitle}`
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
            <p className="text-sm text-[var(--danger)]">{saveMut.error.message}</p>
          ) : null}

          <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
            <span className="font-semibold text-[var(--text-muted)] sm:w-40 sm:shrink-0">Elemen</span>
            <input
              value={form.elemen}
              onChange={(e) => setForm({ ...form, elemen: e.target.value })}
              placeholder="Contoh: Bilangan dan Operasinya"
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-start sm:gap-4">
            <span className="font-semibold text-[var(--text-muted)] sm:w-40 sm:shrink-0 sm:pt-2.5">
              Tujuan Pembelajaran *
            </span>
            <textarea
              required
              rows={3}
              value={form.tujuanPembelajaran}
              onChange={(e) => setForm({ ...form, tujuanPembelajaran: e.target.value })}
              placeholder="Contoh: Peserta didik dapat menyelesaikan operasi hitung bilangan bulat."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm sm:flex-1"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
            <span className="font-semibold text-[var(--text-muted)] sm:w-40 sm:shrink-0">Materi Pokok</span>
            <input
              value={form.materiPokok}
              onChange={(e) => setForm({ ...form, materiPokok: e.target.value })}
              placeholder="Contoh: Operasi bilangan bulat"
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
            <span className="font-semibold text-[var(--text-muted)] sm:w-40 sm:shrink-0">Alokasi JP *</span>
            <input
              type="number"
              required
              min={0}
              max={200}
              value={form.alokasiJp}
              onChange={(e) => setForm({ ...form, alokasiJp: Number(e.target.value) })}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
            />
          </label>

          {!isProsem ? (
            <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
              <span className="font-semibold text-[var(--text-muted)] sm:w-40 sm:shrink-0">
                Ditempatkan di Semester
              </span>
              <select
                value={form.semesterItem}
                onChange={(e) =>
                  setForm({ ...form, semesterItem: e.target.value as ProgramForm['semesterItem'] })
                }
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
                <option value="">Belum ditentukan</option>
              </select>
            </label>
          ) : (
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[var(--text-muted)]">
                Pekan Pelaksanaan
              </span>
              <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
                <table className="w-full min-w-[360px] text-[11px]">
                  <thead className="bg-[var(--surface-muted)] text-[var(--text-muted)]">
                    <tr>
                      <th className="px-2 py-1.5 text-left font-normal">Bulan</th>
                      {PEKAN_OPTIONS.map((pekan) => (
                        <th key={pekan} className="px-1 py-1.5 text-center font-normal">
                          {pekan}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {months.map((bulan) => (
                      <tr key={bulan} className="border-t border-[var(--border-subtle)]">
                        <td className="px-2 py-1 text-[var(--text)]">{bulan}</td>
                        {PEKAN_OPTIONS.map((pekan) => (
                          <td key={pekan} className="px-1 py-1 text-center">
                            <input
                              type="checkbox"
                              checked={(form.distribusi[bulan] ?? []).includes(pekan)}
                              onChange={() => togglePekan(bulan, pekan)}
                              aria-label={`${bulan} pekan ${pekan}`}
                              className="h-4 w-4 accent-[var(--primary)] cursor-pointer"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
            <span className="font-semibold text-[var(--text-muted)] sm:w-40 sm:shrink-0">Keterangan</span>
            <input
              value={form.keterangan}
              onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
              placeholder="Contoh: Asesmen sumatif"
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
            />
          </label>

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
              disabled={saveMut.isPending || !mapel || !kelas}
              className="min-h-[46px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-60 cursor-pointer"
            >
              {saveMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

