import {
  PEKAN_OPTIONS,
  SEMESTER_MONTHS,
  type ProgramItem,
  type ProgramKalenderWeek,
  type ProgramWeekStatus,
  type UserSession,
} from '@madrasah/shared';
import { CircleNotch, Eye, PencilSimple, Plus, Printer, Trash } from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { extractPlainText } from '../lib/docTextFormat';
import { useJadwalGuru, useLembagaProfil, withCurrentOption } from '../lib/useLembagaData';
import { useConfirm } from './ConfirmDialog';
import { DocPreviewModal } from './DocPreviewModal';
import { RichDocContent, RichTextField } from './DocRichEditor';
import { ModalDialog } from './ModalDialog';
import { DocIdentity } from './PelaksanaanShared';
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

const WEEK_STATUS_CELL_CLASS: Record<ProgramWeekStatus, string> = {
  efektif: '',
  libur: 'prosem-week-libur bg-red-100/85 text-red-700',
  ujian: 'prosem-week-ujian bg-amber-100/90 text-amber-800',
  kegiatan: 'prosem-week-kegiatan bg-sky-100/85 text-sky-800',
  none: 'prosem-week-none bg-[var(--surface-muted)]/80 text-[var(--text-muted)]/50',
};

const WEEK_STATUS_SHORT: Record<ProgramWeekStatus, string> = {
  efektif: '',
  libur: 'L',
  ujian: 'U',
  kegiatan: 'K',
  none: '',
};

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatShortDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  if (!m) return iso || '-';
  return `${Number(m[3])} ${SHORT_MONTHS[Number(m[2]) - 1] ?? m[2]}`;
}

function formatAgendaDateRange(start: string, end: string): string {
  if (!end || end === start) return formatShortDate(start);
  return `${formatShortDate(start)}–${formatShortDate(end)}`;
}

function quotaStatusBadge(used: number, quota: number): { label: string; className: string } {
  if (quota <= 0) {
    return {
      label: 'Kuota belum tersedia',
      className: 'bg-[var(--surface-muted)] text-[var(--text-muted)]',
    };
  }
  const diff = used - quota;
  if (diff === 0) {
    return {
      label: 'Sesuai kuota',
      className: 'bg-[var(--success-bg)] text-[var(--success)]',
    };
  }
  if (diff < 0) {
    return {
      label: `Sisa ${Math.abs(diff)} JP`,
      className: 'bg-sky-100 text-sky-800',
    };
  }
  return {
    label: `Lebih ${diff} JP`,
    className: 'bg-[var(--danger-bg)] text-[var(--danger)]',
  };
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
  const kalender = programQuery.data?.kalender;
  const weekLookup = useMemo(() => {
    const map = new Map<string, ProgramKalenderWeek>();
    for (const m of kalender?.months ?? []) {
      for (const w of m.weeks) {
        map.set(`${m.bulan}-${w.pekan}`, w);
      }
    }
    return map;
  }, [kalender]);
  const mapelInfo = useMemo(
    () => masterMapel.find((item) => item.nama.toLowerCase() === mapel.trim().toLowerCase()),
    [masterMapel, mapel],
  );
  const effectiveJpPerPekan =
    kalender?.jpPerPekan && kalender.jpPerPekan > 0
      ? kalender.jpPerPekan
      : mapelInfo && mapelInfo.jjm > 0
        ? mapelInfo.jjm
        : 2;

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
  const [previewItem, setPreviewItem] = useState<ProgramItem | null>(null);
  const [form, setForm] = useState<ProgramForm>(EMPTY_FORM);

  const selectedFormWeeks = useMemo(() => {
    let total = 0;
    let nonEffectiveCount = 0;
    for (const [bulan, weeks] of Object.entries(form.distribusi)) {
      for (const pekan of weeks) {
        total++;
        const info = weekLookup.get(`${bulan}-${pekan}`);
        if (info && !info.efektif) nonEffectiveCount++;
      }
    }
    return { total, nonEffectiveCount };
  }, [form.distribusi, weekLookup]);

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

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-center">
        <div className="filter-row-scroll max-sm:mx-auto">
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

          {mapelInfo && mapelInfo.jjm > 0 ? (
            <span className="rounded-full bg-[var(--nav-active-bg)] px-3 py-1 text-[11px] font-semibold text-[var(--nav-active-text)]">
              JJM {mapelInfo.jjm} JP/pekan
            </span>
          ) : null}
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
          <button
            type="button"
            onClick={openAdd}
            disabled={!mapel || !kelas}
            className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-60 cursor-pointer"
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span>Tambah Tujuan</span>
          </button>
        </div>
      </div>

      {!isJadwalLoading && mapelOptions.length === 0 ? (
        <p className="no-print text-xs text-[var(--text-muted)] max-sm:text-center">
          Pilihan mata pelajaran &amp; kelas mengikuti Jadwal Mengajar pada periode aktif. Minta
          admin mengatur jadwal terlebih dahulu.
        </p>
      ) : null}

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

        <div className="no-print mb-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-4">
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

        <div className="print-only">
          <DocIdentity
            rows={[
              { label: 'Satuan Pendidikan', value: profil?.namaMadrasah || '-' },
              { label: 'Nama Guru', value: user.nama },
              { label: 'Mata Pelajaran', value: mapel || '-' },
              { label: 'Kelas / Fase', value: `${kelas || '-'} / Fase D` },
              { label: 'Tahun Pelajaran', value: tahun },
              ...(isProsem ? [{ label: 'Semester', value: semester }] : []),
              ...(kalender
                ? [
                    {
                      label: 'Pekan & Kuota JP',
                      value: `${kalender.summary.pekanEfektif} pekan efektif × ${effectiveJpPerPekan} JP = ${kalender.summary.kuotaJp} JP`,
                    },
                  ]
                : []),
            ]}
          />
        </div>

        {kalender ? (
          <div className="no-print mb-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 px-3.5 py-2.5 text-xs">
            {isProsem ? (
              (() => {
                const badge = quotaStatusBadge(totalJp, kalender.summary.kuotaJp);
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[var(--text)]">
                      <span className="font-semibold text-[var(--primary)]">
                        Acuan {kalender.summary.sumber === 'rpe' ? 'RPE & Kalender' : 'Kalender Pendidikan'}:
                      </span>
                      <span>
                        <strong>{kalender.summary.pekanEfektif}</strong> pekan efektif
                        <span className="text-[var(--text-muted)]">
                          {' '}
                          (dari {kalender.summary.jumlahPekan} pekan, {kalender.summary.pekanTidakEfektif} tidak efektif)
                        </span>
                      </span>
                      <span>
                        Kuota: <strong>{kalender.summary.kuotaJp} JP</strong>{' '}
                        <span className="text-[var(--text-muted)]">({effectiveJpPerPekan} JP/pekan)</span>
                      </span>
                      <span>
                        Terpakai: <strong>{totalJp} JP</strong>
                      </span>
                    </div>
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>
                );
              })()
            ) : (
              (() => {
                const totalBadge = quotaStatusBadge(totalJp, kalender.summary.kuotaJp);
                const ganjilKuota = kalender.ganjil?.kuotaJp ?? 0;
                const genapKuota = kalender.genap?.kuotaJp ?? 0;
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[var(--text)]">
                      <span className="font-semibold text-[var(--primary)]">
                        Acuan {kalender.summary.sumber === 'rpe' ? 'RPE & Kalender' : 'Kalender Pendidikan'}:
                      </span>
                      <span>
                        Ganjil: <strong>{ganjilJp}</strong> / {ganjilKuota} JP{' '}
                        <span className="text-[var(--text-muted)]">({kalender.ganjil?.pekanEfektif ?? 0} pkn)</span>
                      </span>
                      <span>
                        Genap: <strong>{genapJp}</strong> / {genapKuota} JP{' '}
                        <span className="text-[var(--text-muted)]">({kalender.genap?.pekanEfektif ?? 0} pkn)</span>
                      </span>
                      <span>
                        Total: <strong>{totalJp}</strong> / {kalender.summary.kuotaJp} JP{' '}
                        <span className="text-[var(--text-muted)]">({effectiveJpPerPekan} JP/pekan)</span>
                      </span>
                    </div>
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${totalBadge.className}`}>
                      {totalBadge.label}
                    </span>
                  </div>
                );
              })()
            )}
          </div>
        ) : null}

        {programQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-[var(--text-muted)]">
            <CircleNotch size={18} weight="bold" className="animate-spin" aria-hidden="true" />
            Memuat program...
          </div>
        ) : isProsem ? (
          <div
            tabIndex={0}
            role="region"
            aria-label="Tabel Program Semester"
            className="table-wrapper rounded-lg border border-[var(--border-subtle)]"
          >
            <table className="program-matrix w-full min-w-[960px] border-collapse text-left text-[10px] sm:text-[11px] leading-snug">
              <colgroup className="print-colgroup">
                {[
                  '3%',
                  '8%',
                  '30%',
                  '12%',
                  '4%',
                  ...months.flatMap((bulan) => PEKAN_OPTIONS.map(() => '1.3%')),
                  '10.5%',
                  '0%',
                ].map((width, index) => (
                  <col key={index} style={{ width }} />
                ))}
              </colgroup>
              <thead className="bg-[var(--surface-muted)] text-[11px] font-medium text-[var(--text-muted)]">
                <tr>
                  <th rowSpan={2} className="w-7 border border-[var(--border-subtle)] px-1 py-1.5 text-center">
                    No
                  </th>
                  <th rowSpan={2} className="w-[74px] border border-[var(--border-subtle)] px-1.5 py-1.5">
                    Elemen
                  </th>
                  <th
                    rowSpan={2}
                    className="min-w-[260px] border border-[var(--border-subtle)] px-1.5 py-1.5"
                  >
                    Tujuan Pembelajaran
                  </th>
                  <th rowSpan={2} className="w-[150px] border border-[var(--border-subtle)] px-1.5 py-1.5">
                    Materi Pokok
                  </th>
                  <th rowSpan={2} className="w-8 border border-[var(--border-subtle)] px-1 py-1.5 text-center">
                    JP
                  </th>
                  {months.map((bulan) => (
                    <th
                      key={bulan}
                      colSpan={PEKAN_OPTIONS.length}
                      className="prosem-month-th border border-[var(--border-subtle)] px-0.5 py-1 text-center"
                    >
                      {bulan}
                    </th>
                  ))}
                  <th rowSpan={2} className="w-[110px] border border-[var(--border-subtle)] px-1.5 py-1.5">
                    Keterangan
                  </th>
                  <th
                    rowSpan={2}
                    className="no-print w-9 border border-[var(--border-subtle)] px-1 py-1.5 text-center"
                  >
                    Aksi
                  </th>
                </tr>
                <tr>
                  {months.map((bulan) =>
                    PEKAN_OPTIONS.map((pekan) => {
                      const info = weekLookup.get(`${bulan}-${pekan}`);
                      const status = info?.status ?? 'efektif';
                      return (
                        <th
                          key={`${bulan}-${pekan}`}
                          title={info ? `${bulan} Pekan ${pekan}: ${info.label}` : `${bulan} Pekan ${pekan}`}
                          className={`prosem-week-cell border border-[var(--border-subtle)] py-0.5 text-center font-medium ${WEEK_STATUS_CELL_CLASS[status]}`}
                        >
                          {pekan}
                        </th>
                      );
                    }),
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
                      <td className="border border-[var(--border-subtle)] px-1 py-1 text-center">
                        {index + 1}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-1.5 py-1">
                        {item.elemen || '-'}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-1.5 py-1 font-medium">
                        <RichDocContent
                          value={item.tujuanPembelajaran}
                          className="doc-rich-table"
                          fallback="-"
                        />
                      </td>
                      <td className="border border-[var(--border-subtle)] px-1.5 py-1">
                        {item.materiPokok || '-'}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-1 py-1 text-center font-normal">
                        {item.alokasiJp}
                      </td>
                      {months.map((bulan) =>
                        PEKAN_OPTIONS.map((pekan) => {
                          const info = weekLookup.get(`${bulan}-${pekan}`);
                          const status = info?.status ?? 'efektif';
                          const checked = (item.distribusi[bulan] ?? []).includes(pekan);
                          const blockMark = !checked && status !== 'efektif' ? WEEK_STATUS_SHORT[status] : '';
                          return (
                            <td
                              key={`${item.id}-${bulan}-${pekan}`}
                              title={info ? `${bulan} Pekan ${pekan}: ${info.label}` : undefined}
                              className={`prosem-week-cell border border-[var(--border-subtle)] py-1 text-center ${
                                status !== 'efektif' ? WEEK_STATUS_CELL_CLASS[status] : 'text-[var(--primary)]'
                              }`}
                            >
                              {checked ? '✓' : blockMark ? <span className="text-[9px] font-semibold opacity-75">{blockMark}</span> : ''}
                            </td>
                          );
                        }),
                      )}
                      <td className="border border-[var(--border-subtle)] px-1.5 py-1">
                        {item.keterangan || '-'}
                      </td>
                      <td className="no-print border border-[var(--border-subtle)] px-0.5 py-1 text-center">
                        <TableRowActions
                          compact
                          label={`Aksi ${extractPlainText(item.tujuanPembelajaran)}`}
                          actions={[
                            {
                              label: 'Lihat',
                              icon: <Eye size={15} aria-hidden="true" />,
                              onSelect: () => setPreviewItem(item),
                            },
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
                                  description: `“${extractPlainText(item.tujuanPembelajaran)}” akan dihapus dari Program Semester.`,
                                });
                                if (yakin) delMut.mutate(item.id);
                              },
                            },
                          ]}
                        />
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
                      className="border border-[var(--border-subtle)] px-1.5 py-1.5 text-right"
                    >
                      Jumlah
                    </td>
                    <td className="border border-[var(--border-subtle)] px-1 py-1.5 text-center text-[var(--primary)]">
                      {totalJp}
                    </td>
                    <td
                      colSpan={months.length * PEKAN_OPTIONS.length + 1}
                      className="border border-[var(--border-subtle)] px-1.5 py-1.5 text-[var(--text-muted)]"
                    >
                      Total alokasi {totalJp} JP
                      {kalender
                        ? ` / kuota ${kalender.summary.kuotaJp} JP (${kalender.summary.pekanEfektif} pekan efektif × ${effectiveJpPerPekan} JP)`
                        : mapelInfo && mapelInfo.jjm > 0
                          ? ` · JJM ${mapelInfo.jjm} JP/pekan`
                          : ''}
                    </td>
                    <td className="no-print border border-[var(--border-subtle)] px-0.5 py-1.5" />
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label="Tabel Program Tahunan"
            className="table-wrapper rounded-lg border border-[var(--border-subtle)]"
          >
            <table className="w-full border-collapse text-left text-[10px] sm:text-[11.5px] leading-snug">
              <colgroup className="print-colgroup">
                {['5%', '14%', '29%', '15%', '10%', '9%', '18%', '0%'].map((width, index) => (
                  <col key={index} style={{ width }} />
                ))}
              </colgroup>
              <thead className="bg-[var(--surface-muted)] text-[11.5px] font-medium text-[var(--text-muted)]">
                <tr>
                  <th className="w-8 border border-[var(--border-subtle)] px-1 py-1.5 text-center">No</th>
                  <th className="w-24 border border-[var(--border-subtle)] px-2 py-1.5">Elemen</th>
                  <th className="min-w-[260px] border border-[var(--border-subtle)] px-2 py-1.5">
                    Tujuan Pembelajaran
                  </th>
                  <th className="w-36 border border-[var(--border-subtle)] px-2 py-1.5">Materi Pokok</th>
                  <th className="w-16 border border-[var(--border-subtle)] px-1.5 py-1.5 text-center">
                    Semester
                  </th>
                  <th className="w-16 border border-[var(--border-subtle)] px-1.5 py-1.5 text-center">
                    Alokasi JP
                  </th>
                  <th className="w-28 border border-[var(--border-subtle)] px-2 py-1.5">Keterangan</th>
                  <th className="no-print w-10 border border-[var(--border-subtle)] px-1 py-1.5 text-center">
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
                      <td className="border border-[var(--border-subtle)] px-1 py-1.5 text-center">
                        {index + 1}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-2 py-1.5">
                        {item.elemen || '-'}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-2 py-1.5 font-medium">
                        <RichDocContent
                          value={item.tujuanPembelajaran}
                          className="doc-rich-table"
                          fallback="-"
                        />
                      </td>
                      <td className="border border-[var(--border-subtle)] px-2 py-1.5">
                        {item.materiPokok || '-'}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-1.5 py-1.5 text-center">
                        {item.semesterItem || '-'}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-1.5 py-1.5 text-center font-normal">
                        {item.alokasiJp}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-2 py-1.5">
                        {item.keterangan || '-'}
                      </td>
                      <td className="no-print border border-[var(--border-subtle)] px-1 py-1.5 text-center">
                        <TableRowActions
                          compact
                          label={`Aksi ${extractPlainText(item.tujuanPembelajaran)}`}
                          actions={[
                            {
                              label: 'Lihat',
                              icon: <Eye size={15} aria-hidden="true" />,
                              onSelect: () => setPreviewItem(item),
                            },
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
                                  description: `“${extractPlainText(item.tujuanPembelajaran)}” akan dihapus dari Program Tahunan.`,
                                });
                                if (yakin) delMut.mutate(item.id);
                              },
                            },
                          ]}
                        />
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
                      Ganjil {ganjilJp}
                      {kalender?.ganjil ? `/${kalender.ganjil.kuotaJp}` : ''} JP · Genap {genapJp}
                      {kalender?.genap ? `/${kalender.genap.kuotaJp}` : ''} JP
                    </td>
                    <td className="no-print border border-[var(--border-subtle)] px-1 py-2" />
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        )}

        {isProsem && kalender ? (
          <div className="prosem-legend mt-3 space-y-1.5 text-[11px] text-[var(--text-muted)] print:mt-2 print:text-[8pt] print:text-black">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-semibold text-[var(--text)] print:text-black">Keterangan Pekan:</span>
              <span className="inline-flex items-center gap-1">
                <span className="prosem-swatch prosem-week-libur inline-flex h-4 w-4 items-center justify-center rounded border border-red-300 bg-red-100 text-[9px] font-bold text-red-700">
                  L
                </span>
                <span>Libur / Cuti</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="prosem-swatch prosem-week-ujian inline-flex h-4 w-4 items-center justify-center rounded border border-amber-300 bg-amber-100 text-[9px] font-bold text-amber-800">
                  U
                </span>
                <span>Ujian / ASAS</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="prosem-swatch prosem-week-kegiatan inline-flex h-4 w-4 items-center justify-center rounded border border-sky-300 bg-sky-100 text-[9px] font-bold text-sky-800">
                  K
                </span>
                <span>Kegiatan Madrasah</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="prosem-swatch prosem-week-none inline-block h-4 w-4 rounded border border-[var(--border-subtle)] bg-[var(--surface-muted)]" />
                <span>Pekan ke-5 tidak ada</span>
              </span>
            </div>
            {(kalender.agendas?.length ?? 0) > 0 ? (
              <p className="leading-snug">
                <span className="font-semibold text-[var(--text)] print:text-black">
                  Agenda Kalender Pendidikan:{' '}
                </span>
                {kalender.agendas!
                  .map((a) => `${formatAgendaDateRange(a.tanggalMulai, a.tanggalSelesai)} (${a.judul})`)
                  .join(' · ')}
              </p>
            ) : null}
          </div>
        ) : null}

        <PrintSignature profil={profil} user={user} />
      </section>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size={isProsem ? 'lg' : 'md'}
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
            <p role="alert" className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
              {saveMut.error.message}
            </p>
          ) : null}

          <div className="form-grid-2">
            <label className="form-field">
              <span className="form-label">Elemen</span>
              <input
                value={form.elemen}
                onChange={(e) => setForm({ ...form, elemen: e.target.value })}
                placeholder="Contoh: Al-Qur'an / Hadis / Tajwid"
                className="form-control"
              />
            </label>

            <label className="form-field">
              <span className="form-label">Alokasi JP *</span>
              <input
                type="number"
                required
                min={0}
                max={200}
                value={form.alokasiJp}
                onChange={(e) => setForm({ ...form, alokasiJp: Number(e.target.value) })}
                className="form-control"
              />
            </label>
          </div>

          <RichTextField
            label="Tujuan Pembelajaran *"
            required
            rows={3}
            value={form.tujuanPembelajaran}
            onChange={(val) => setForm({ ...form, tujuanPembelajaran: val })}
            placeholder="Contoh: Peserta didik dapat menyelesaikan operasi hitung bilangan bulat."
          />

          <div className="form-grid-2">
            <label className="form-field">
              <span className="form-label">Materi Pokok</span>
              <input
                value={form.materiPokok}
                onChange={(e) => setForm({ ...form, materiPokok: e.target.value })}
                placeholder="Contoh: Operasi bilangan bulat"
                className="form-control"
              />
            </label>

            {!isProsem ? (
              <label className="form-field">
                <span className="form-label">Ditempatkan di Semester</span>
                <select
                  value={form.semesterItem}
                  onChange={(e) =>
                    setForm({ ...form, semesterItem: e.target.value as ProgramForm['semesterItem'] })
                  }
                  className="form-control"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                  <option value="">Belum ditentukan</option>
                </select>
              </label>
            ) : (
              <label className="form-field">
                <span className="form-label">Keterangan</span>
                <input
                  value={form.keterangan}
                  onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                  placeholder="Contoh: Bab 1 / Asesmen sumatif"
                  className="form-control"
                />
              </label>
            )}
          </div>

          {!isProsem ? (
            <label className="form-field">
              <span className="form-label">Keterangan</span>
              <input
                value={form.keterangan}
                onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                placeholder="Contoh: Bab 1 / Asesmen sumatif"
                className="form-control"
              />
            </label>
          ) : (
            <div className="form-field">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="form-label">Pekan Pelaksanaan (mengacu Kalender Pendidikan)</span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Dipilih <strong>{selectedFormWeeks.total}</strong> pekan (≈{' '}
                  <strong>{selectedFormWeeks.total * effectiveJpPerPekan} JP</strong>)
                </span>
              </div>
              {selectedFormWeeks.nonEffectiveCount > 0 ? (
                <p className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                  Perhatian: {selectedFormWeeks.nonEffectiveCount} pekan yang dicentang bertepatan
                  dengan pekan tidak efektif di Kalender Pendidikan (Libur / ASAS / Kegiatan).
                </p>
              ) : null}
              <div className="overflow-x-auto rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface)]">
                <table className="w-full min-w-[360px] text-xs">
                  <thead className="bg-[var(--surface-muted)] text-[var(--text-muted)]">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold">Bulan</th>
                      {PEKAN_OPTIONS.map((pekan) => (
                        <th key={pekan} className="px-1.5 py-2 text-center font-semibold">
                          P{pekan}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {months.map((bulan) => {
                      const monthMeta = kalender?.months?.find((m) => m.bulan === bulan);
                      return (
                        <tr key={bulan} className="border-t border-[var(--border-subtle)] hover:bg-[var(--surface-muted)]/60">
                          <td className="px-3 py-2 font-medium text-[var(--text)]">
                            <div>{bulan}</div>
                            {monthMeta ? (
                              <div className="text-[10px] font-normal text-[var(--text-muted)]">
                                {monthMeta.pekanEfektif}/{monthMeta.jumlahPekan} pekan efektif
                              </div>
                            ) : null}
                          </td>
                          {PEKAN_OPTIONS.map((pekan) => {
                            const info = weekLookup.get(`${bulan}-${pekan}`);
                            const status = info?.status ?? 'efektif';
                            const disabled = status === 'none';
                            const checked = (form.distribusi[bulan] ?? []).includes(pekan);
                            return (
                              <td
                                key={pekan}
                                title={info ? `${bulan} Pekan ${pekan}: ${info.label}` : undefined}
                                className={`px-1.5 py-1.5 text-center ${
                                  status !== 'efektif' ? WEEK_STATUS_CELL_CLASS[status] : ''
                                }`}
                              >
                                {disabled ? (
                                  <span className="text-[11px] text-[var(--text-muted)]/60">—</span>
                                ) : (
                                  <div className="flex flex-col items-center gap-0.5">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => togglePekan(bulan, pekan)}
                                      aria-label={`${bulan} pekan ${pekan}${info && !info.efektif ? ` (${info.label})` : ''}`}
                                      className="h-4 w-4 accent-[var(--primary)] cursor-pointer"
                                    />
                                    {status !== 'efektif' ? (
                                      <span className="text-[9px] font-bold leading-none">
                                        {WEEK_STATUS_SHORT[status]}
                                      </span>
                                    ) : null}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Kode warna: <strong>L</strong> = Libur/Cuti, <strong>U</strong> = Ujian/ASAS,{' '}
                <strong>K</strong> = Kegiatan Madrasah, <strong>—</strong> = tidak ada pekan ke-5.
              </p>
            </div>
          )}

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
              disabled={saveMut.isPending || !mapel || !kelas}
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
        title={isProsem ? 'Pratinjau Program Semester' : 'Pratinjau Program Tahunan'}
        subtitle={`${mapel || '-'} · Kelas ${kelas || '-'} · ${tahun}${isProsem ? ` · Semester ${semester}` : ''}`}
        meta={
          previewItem
            ? [
                { label: 'Elemen', value: previewItem.elemen || '-' },
                { label: 'Materi Pokok', value: previewItem.materiPokok || '-' },
                { label: 'Alokasi Waktu', value: `${previewItem.alokasiJp} JP` },
                ...(!isProsem
                  ? [{ label: 'Semester', value: previewItem.semesterItem || '-' }]
                  : []),
              ]
            : []
        }
        sections={
          previewItem
            ? [
                {
                  fields: [
                    {
                      label: 'Tujuan Pembelajaran',
                      value: previewItem.tujuanPembelajaran,
                      rich: true,
                    },
                    ...(isProsem
                      ? [
                          {
                            label: 'Distribusi Pekan',
                            value:
                              months
                                .map((bulan) => {
                                  const weeks = previewItem.distribusi[bulan] ?? [];
                                  return weeks.length > 0
                                    ? `${bulan}: Pekan ${weeks.join(', ')}`
                                    : null;
                                })
                                .filter(Boolean)
                                .join(' · ') || 'Belum diatur',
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
        onPrint={() => window.print()}
      />
    </div>
  );
}

