import {
  KELAS_OPTIONS,
  TAHUN_PELAJARAN_OPTIONS,
  type JadwalItem,
  type UserSession,
} from '@madrasah/shared';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api';

const FALLBACK_TAHUN_PELAJARAN = TAHUN_PELAJARAN_OPTIONS[1] ?? '2026/2027';

/** Mengambil daftar nama kelas dari pengaturan lembaga admin dengan fallback konstanta bawaan. */
export function useKelasOptions(): string[] {
  const query = useQuery({
    queryKey: ['lembaga', 'kelas', 'public'],
    queryFn: () => api.listPublicLembagaKelas(),
    staleTime: 5 * 60 * 1000,
  });

  return useMemo(() => {
    const items = query.data?.items ?? [];
    return items.length > 0 ? items : [...KELAS_OPTIONS];
  }, [query.data?.items]);
}

/** Mengambil profil lembaga aktif (tahun pelajaran & semester aktif) dari pengaturan admin. */
export function useLembagaProfil() {
  const query = useQuery({
    queryKey: ['lembaga', 'profil'],
    queryFn: () => api.getPublicLembagaProfil(),
    staleTime: 30 * 1000,
    refetchOnMount: 'always',
  });

  const profil = query.data?.profil;
  const tahunPelajaranAktif = profil?.tahunPelajaranAktif || FALLBACK_TAHUN_PELAJARAN;
  const semesterAktif: 'Ganjil' | 'Genap' = profil?.semesterAktif === 'Genap' ? 'Genap' : 'Ganjil';

  const tahunOptions = useMemo(
    () => Array.from(new Set([tahunPelajaranAktif, ...TAHUN_PELAJARAN_OPTIONS])),
    [tahunPelajaranAktif],
  );

  return {
    profil,
    isLoaded: Boolean(profil),
    tahunPelajaranAktif,
    semesterAktif,
    tahunOptions,
  };
}

/**
 * State filter Tahun Pelajaran & Semester yang seragam untuk seluruh menu
 * (Perencanaan, Pelaksanaan, dan Penilaian).
 */
export function usePeriodeFilter() {
  const { profil, isLoaded, tahunPelajaranAktif, semesterAktif, tahunOptions } = useLembagaProfil();
  const [tahun, setTahun] = useState(tahunPelajaranAktif);
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>(semesterAktif);

  useEffect(() => setTahun(tahunPelajaranAktif), [tahunPelajaranAktif]);
  useEffect(() => setSemester(semesterAktif), [semesterAktif]);

  return {
    profil,
    isLoaded,
    tahun,
    setTahun,
    semester,
    setSemester,
    tahunOptions,
    tahunPelajaranAktif,
    semesterAktif,
  };
}

/**
 * Opsi mapel & kelas dari Jadwal Mengajar guru sesuai periode yang diatur admin
 * (atau periode yang sedang dipilih pada filter).
 */
export function useJadwalGuru(
  user?: UserSession | null,
  periode?: { tahunPelajaran?: string; semester?: string; enabled?: boolean },
) {
  const tahun = periode?.tahunPelajaran;
  const semester = periode?.semester;
  const isEnabled = Boolean(user) && (periode?.enabled ?? true);

  const query = useQuery({
    queryKey: tahun || semester ? ['jadwal', tahun ?? '', semester ?? ''] : ['jadwal'],
    queryFn: () =>
      tahun || semester
        ? api.listJadwal({ tahunPelajaran: tahun, semester })
        : api.listJadwal(),
    enabled: isEnabled,
    staleTime: 60 * 1000,
  });

  const items = useMemo<JadwalItem[]>(() => {
    const raw = query.data?.items ?? [];
    return raw.filter((item) => {
      const mapel = (item.mapel ?? '').trim();
      const kelas = (item.kelas ?? '').trim();
      return mapel !== '' && mapel !== '-' && kelas !== '';
    });
  }, [query.data?.items]);

  const allKelasOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      const k = item.kelas.trim();
      if (k) set.add(k);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const mapelOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of items) {
      const name = item.mapel.trim();
      const key = name.toLowerCase();
      if (!seen.has(key)) seen.set(key, name);
    }
    return Array.from(seen.values());
  }, [items]);

  const kelasByMapel = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const item of items) {
      const key = item.mapel.trim().toLowerCase();
      const kelas = item.kelas.trim();
      const list = map.get(key) ?? [];
      if (!list.includes(kelas)) list.push(kelas);
      map.set(key, list);
    }
    return map;
  }, [items]);

  const kelasOptionsFor = useCallback(
    (mapel: string) => {
      if (!mapel) return [];
      return kelasByMapel.get(mapel.trim().toLowerCase()) ?? [];
    },
    [kelasByMapel],
  );

  const defaultMapelFor = useCallback(
    (preferred?: string) => {
      const key = (preferred ?? '').trim().toLowerCase();
      if (key && key !== '-') {
        const match = mapelOptions.find((name) => name.toLowerCase() === key);
        if (match) return match;
      }
      return mapelOptions[0] ?? '';
    },
    [mapelOptions],
  );

  return {
    items,
    mapelOptions,
    allKelasOptions,
    kelasOptionsFor,
    defaultMapelFor,
    isLoading: query.isLoading,
  };
}

/** Memastikan nilai aktif tetap muncul di daftar opsi select meski data lama berbeda dari daftar terbaru. */
export function withCurrentOption(options: readonly string[], current: string): string[] {
  if (!current || options.includes(current)) return [...options];
  return [current, ...options];
}
