import {
  KELAS_OPTIONS,
  TAHUN_PELAJARAN_OPTIONS,
  type JadwalItem,
  type UserSession,
} from '@madrasah/shared';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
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
    staleTime: 5 * 60 * 1000,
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
 * Opsi mapel & kelas dari Jadwal Mengajar guru pada periode aktif.
 * Menjadi sumber filter mapel/kelas di menu Perangkat Pembelajaran agar
 * tidak memakai daftar mapel statis atau default kelas dari master sekolah.
 */
export function useJadwalGuru(user?: UserSession | null) {
  const query = useQuery({
    queryKey: ['jadwal'],
    queryFn: () => api.listJadwal(),
    enabled: Boolean(user),
    staleTime: 5 * 60 * 1000,
  });

  const items = useMemo<JadwalItem[]>(() => {
    const raw = query.data?.items ?? [];
    return raw.filter((item) => {
      const mapel = (item.mapel ?? '').trim();
      const kelas = (item.kelas ?? '').trim();
      return mapel !== '' && mapel !== '-' && kelas !== '';
    });
  }, [query.data?.items]);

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
