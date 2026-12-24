import {
  type LembagaProfil,
  type PerangkatDokumen,
  type PerangkatJenis,
  type UserSession,
} from '@madrasah/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useJadwalGuru, useLembagaProfil, withCurrentOption } from '../lib/useLembagaData';
import { BrandLogo } from './BrandLogo';

export function todayIndo(): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

/**
 * Ekstrak nama kota/kabupaten singkat dari alamat madrasah agar baris tanggal
 * pengesahan mengikuti tata naskah dinas ("<Kota>, <Tanggal>").
 */
export function formatSignatureDate(alamat?: string, explicitDate?: string): string {
  if (explicitDate) return explicitDate;
  const dateText = todayIndo();
  if (!alamat) return dateText;
  const match = alamat.match(/\b(?:Kab(?:upaten)?\.?|Kota)\s+([A-Za-z\s]{2,28}?)(?:,|\.|;|\d|$)/i);
  if (match?.[1]) return `${match[1].trim()}, ${dateText}`;
  return dateText;
}

/**
 * State bersama halaman perangkat: filter identitas, daftar dokumen yang
 * tersimpan, serta mutasi simpan/hapus untuk jenis dokumen tertentu.
 */
export function usePerangkatBase(jenis: PerangkatJenis, user: UserSession) {
  const qc = useQueryClient();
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

  const query = useQuery({
    queryKey: ['perangkat', jenis, tahun, semester, mapel, kelas],
    queryFn: () =>
      api.getPerangkat({
        jenis,
        tahunPelajaran: tahun,
        semester,
        mapel,
        kelas,
      }),
    enabled: Boolean(tahun && mapel && kelas),
    refetchOnWindowFocus: false,
  });

  const items = useMemo<PerangkatDokumen[]>(
    () => query.data?.items ?? [],
    [query.data?.items],
  );

  const identity = {
    jenis,
    tahunPelajaran: tahun,
    semester,
    mapel,
    kelas,
    fase: 'D',
  };

  const saveMut = useMutation({
    mutationFn: (payload: { id?: number | null; judul: string; data: unknown }) =>
      api.savePerangkat({ ...identity, ...payload }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['perangkat', jenis] });
    },
  });

  const delMut = useMutation({
    mutationFn: (id: number) => api.deletePerangkat(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['perangkat', jenis] });
    },
  });

  const mapelInfo = useMemo(
    () =>
      masterMapel.find((item) => item.nama.toLowerCase() === mapel.trim().toLowerCase()),
    [masterMapel, mapel],
  );

  return {
    user,
    profil,
    tahun,
    setTahun,
    tahunOptions,
    semester,
    setSemester,
    mapel,
    setMapel,
    mapelOptions,
    mapelInfo,
    kelas,
    setKelas,
    kelasOptions,
    isJadwalLoading,
    items,
    isLoading: query.isLoading,
    error: query.error,
    saveMut,
    delMut,
  };
}

export type PerangkatBase = ReturnType<typeof usePerangkatBase>;

/**
 * Pilihan filter Tahun Pelajaran & Semester standar yang dipakai bersama
 * di menu Perencanaan, Pelaksanaan, dan Penilaian.
 */
export function PeriodeFilterSelects({
  tahun,
  onTahunChange,
  tahunOptions,
  semester,
  onSemesterChange,
}: {
  tahun: string;
  onTahunChange: (tahun: string) => void;
  tahunOptions: string[];
  semester: 'Ganjil' | 'Genap';
  onSemesterChange: (semester: 'Ganjil' | 'Genap') => void;
}) {
  return (
    <>
      <select
        aria-label="Tahun Pelajaran"
        title="Tahun Pelajaran"
        value={tahun}
        onChange={(e) => onTahunChange(e.target.value)}
        className="filter-select select-tahun-semester min-h-[44px]"
      >
        {withCurrentOption(tahunOptions, tahun).map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>

      <select
        aria-label="Semester"
        title="Semester"
        value={semester}
        onChange={(e) => onSemesterChange(e.target.value as 'Ganjil' | 'Genap')}
        className="filter-select select-tahun-semester min-h-[44px]"
      >
        <option value="Ganjil">Ganjil (Jul–Des)</option>
        <option value="Genap">Genap (Jan–Jun)</option>
      </select>
    </>
  );
}

/** Fase Kurikulum Merdeka berdasarkan tingkat kelas (MTs: VII–IX = Fase D). */
export function faseDariKelas(kelas: string): string {
  const tingkat = (kelas || '')
    .trim()
    .toUpperCase()
    .match(/^(XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)(?![A-Z])/)?.[1];
  switch (tingkat) {
    case 'I':
    case 'II':
      return 'A';
    case 'III':
    case 'IV':
      return 'B';
    case 'V':
    case 'VI':
      return 'C';
    case 'X':
      return 'E';
    case 'XI':
    case 'XII':
      return 'F';
    default:
      return 'D';
  }
}

export function PerangkatFilters({ base, fase }: { base: PerangkatBase; fase?: string }) {
  return (
    <div className="no-print filter-row-scroll max-sm:mx-auto">
      <PeriodeFilterSelects
        tahun={base.tahun}
        onTahunChange={base.setTahun}
        tahunOptions={base.tahunOptions}
        semester={base.semester}
        onSemesterChange={base.setSemester}
      />

      <select
        aria-label="Mata Pelajaran"
        title="Mata Pelajaran"
        value={base.mapel}
        onChange={(e) => base.setMapel(e.target.value)}
        disabled={base.mapelOptions.length === 0}
        className="filter-select min-h-[44px] disabled:opacity-60"
      >
        {base.mapelOptions.length === 0 ? (
          <option value="">
            {base.isJadwalLoading ? 'Memuat jadwal mengajar...' : 'Belum ada jadwal mengajar'}
          </option>
        ) : (
          withCurrentOption(base.mapelOptions, base.mapel).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))
        )}
      </select>

      <select
        aria-label="Kelas"
        title="Kelas"
        value={base.kelas}
        onChange={(e) => base.setKelas(e.target.value)}
        disabled={base.kelasOptions.length === 0}
        className="filter-select min-h-[44px] disabled:opacity-60"
      >
        {base.kelasOptions.length === 0 ? (
          <option value="">
            {base.isJadwalLoading ? 'Memuat jadwal mengajar...' : 'Belum ada kelas di jadwal'}
          </option>
        ) : (
          withCurrentOption(base.kelasOptions, base.kelas).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))
        )}
      </select>

      <span
        title="Fase Kurikulum Merdeka sesuai kelas terpilih"
        className="inline-flex min-h-[34px] items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-[11px] font-semibold text-[var(--text)]"
      >
        Fase {fase || faseDariKelas(base.kelas)}
      </span>

      {!base.isJadwalLoading && base.mapelOptions.length === 0 ? (
        <span className="text-xs text-[var(--text-muted)]">
          Pilihan mata pelajaran & kelas mengikuti Jadwal Mengajar pada periode aktif. Minta admin
          mengatur jadwal terlebih dahulu.
        </span>
      ) : null}

      {base.mapelInfo && base.mapelInfo.jjm > 0 ? (
        <span className="rounded-full bg-[var(--nav-active-bg)] px-3 py-1 text-[11px] font-semibold text-[var(--nav-active-text)]">
          JJM {base.mapelInfo.jjm} JP/pekan
        </span>
      ) : null}
    </div>
  );
}

export function PerangkatIdentity({ base, fase = 'D' }: { base: PerangkatBase; fase?: string }) {
  const rows: [string, string][] = [
    ['Satuan Pendidikan', base.profil?.namaMadrasah || '-'],
    ['Nama Guru', base.user.nama],
    ['Mata Pelajaran', base.mapel || '-'],
    ['Kelas / Fase', `${base.kelas || '-'} / Fase ${fase || 'D'}`],
    ['Tahun Pelajaran', base.tahun],
    ['Semester', base.semester],
  ];

  return (
    <div className="print-only doc-identity-box">
      <div className="doc-identity-grid">
        {rows.map(([label, value]) => (
          <div key={label} className="doc-identity-row">
            <span className="doc-identity-label">{label}</span>
            <span className="doc-identity-colon">:</span>
            <span className="doc-identity-value">{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PrintKop({
  profil,
  title,
  subtitle,
}: {
  profil?: LembagaProfil;
  title: string;
  subtitle?: string;
}) {
  return (
    <header className="print-only print-kop mb-5 text-black">
      <div className="grid grid-cols-[56px_1fr_56px] items-center gap-3 border-b-[3px] border-double border-black pb-2.5">
        <div className="flex items-center justify-center">
          {profil?.logoUrl ? (
            <BrandLogo
              src={profil.logoUrl}
              size={52}
              alt={`Logo ${profil.namaMadrasah || 'Madrasah'}`}
            />
          ) : (
            <span aria-hidden="true" className="inline-block h-[52px] w-[52px]" />
          )}
        </div>
        <div className="text-center leading-snug">
          <p className="text-[13pt] font-bold uppercase tracking-wide">
            {profil?.namaMadrasah || 'MADRASAH'}
          </p>
          {profil?.nsm || profil?.npsn ? (
            <p className="mt-0.5 text-[9pt]">
              {profil?.nsm ? `NSM: ${profil.nsm}` : ''}
              {profil?.nsm && profil?.npsn ? '   |   ' : ''}
              {profil?.npsn ? `NPSN: ${profil.npsn}` : ''}
            </p>
          ) : null}
          {profil?.alamat ? <p className="mt-0.5 text-[9.5pt]">{profil.alamat}</p> : null}
          {profil?.telepon || profil?.email ? (
            <p className="text-[9pt]">
              {profil?.telepon ? `Telp. ${profil.telepon}` : ''}
              {profil?.telepon && profil?.email ? ' • ' : ''}
              {profil?.email ? `Email: ${profil.email}` : ''}
            </p>
          ) : null}
        </div>
        <div aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-center text-[11.5pt] font-bold uppercase tracking-wide underline underline-offset-4">
        {title}
      </h2>
      {subtitle ? <p className="mt-1 text-center text-[10pt]">{subtitle}</p> : null}
    </header>
  );
}

export function PrintSignature({
  profil,
  user,
  signerLabel = 'Guru Mata Pelajaran',
  dateLabel,
}: {
  profil?: LembagaProfil;
  user?: UserSession | null;
  signerLabel?: string;
  dateLabel?: string;
}) {
  const profilGuruQuery = useQuery({
    queryKey: ['profil-guru'],
    queryFn: () => (api.getGuruProfil ? api.getGuruProfil() : Promise.resolve(null)),
    enabled: Boolean(user),
    staleTime: 5 * 60 * 1000,
  });

  const detail = profilGuruQuery.data?.profil;
  const nipRaw = detail?.nip && detail.nip !== '-' ? detail.nip.trim() : '';
  const nuptkRaw = detail?.nuptkNik ? detail.nuptkNik.trim() : '';
  const teacherIdLabel = nipRaw
    ? `NIP. ${nipRaw}`
    : nuptkRaw
      ? `NUPTK/NIK. ${nuptkRaw}`
      : 'NIP/NUPTK. ..............................';

  return (
    <footer className="print-only print-signature mt-8 text-[10.5pt] leading-snug text-black">
      <div className="grid grid-cols-2 gap-12">
        <div className="text-center">
          <p>Mengetahui,</p>
          <p>Kepala Madrasah</p>
          <div className="h-16" />
          <p className="font-bold underline underline-offset-2">
            {profil?.kepalaMadrasah || '..............................'}
          </p>
          <p className="mt-0.5">NIP. {profil?.nipKepala || '..............................'}</p>
        </div>
        <div className="text-center">
          <p>{formatSignatureDate(profil?.alamat, dateLabel)}</p>
          <p>{signerLabel}</p>
          <div className="h-16" />
          <p className="font-bold underline underline-offset-2">
            {user?.nama || '..............................'}
          </p>
          <p className="mt-0.5">{teacherIdLabel}</p>
        </div>
      </div>
    </footer>
  );
}
