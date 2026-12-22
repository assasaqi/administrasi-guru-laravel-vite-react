import type {
  AdminDashboardStats,
  BahanAjarInput,
  BahanAjarItem,
  DaftarGuruInput,
  DaftarGuruItem,
  DokumenModuleInput,
  DokumenModuleItem,
  GuruAccountInput,
  GuruAccountItem,
  GuruDashboardData,
  GuruProfil,
  JamBelajarItem,
  JadwalInput,
  JadwalItem,
  JurnalInput,
  JurnalItem,
  KalenderInput,
  KalenderItem,
  LembagaKelasBulkInput,
  LembagaKelasInput,
  LembagaKelasItem,
  LembagaMapelInput,
  LembagaMapelItem,
  LembagaMapelOption,
  LembagaProfil,
  LembagaProfilInput,
  LkpdInput,
  LkpdItem,
  LoginInput,
  LoginLogItem,
  NilaiDetailResponse,
  NilaiRekapResponse,
  NilaiSaveInput,
  NilaiSummaryItem,
  PengaturanAplikasi,
  PengaturanAplikasiInput,
  PresensiInput,
  PresensiSummaryItem,
  PerangkatDokumen,
  PerangkatSaveInput,
  ProgramData,
  ProgramItem,
  ProgramItemCreateInput,
  ProgramItemInput,
  ProgramKalenderMeta,
  RpeInput,
  RpeItem,
  RpePlanResult,
  SiswaInput,
  SiswaItem,
  SiswaNaikKelasInput,
  SiswaPindahKelasInput,
  SiswaRiwayatItem,
  UserSession,
  WaliKelasCatatanInput,
  WaliKelasKelasItem,
  WaliKelasRekapResponse,
} from '@madrasah/shared';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ApiError';
    this.status = status;
  }
}

const REQUEST_TIMEOUT_MS = 30_000;

function readCookie(name: string): string {
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const value = part.trim();
    if (value.startsWith(prefix)) {
      return decodeURIComponent(value.slice(prefix.length));
    }
  }
  return '';
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? 'GET').toUpperCase();
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(init?.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };

  // Laravel melindungi request mutasi dengan token CSRF dari cookie XSRF-TOKEN.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const xsrf = readCookie('XSRF-TOKEN');
    if (xsrf) headers['X-XSRF-TOKEN'] = xsrf;
  }

  const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeoutSignal]) : timeoutSignal;

  let res: Response;
  try {
    res = await fetch(url, {
      credentials: 'same-origin',
      ...init,
      signal,
      method,
      headers,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      throw new ApiError('Permintaan melebihi batas waktu. Silakan coba lagi.', 408, {
        cause: err,
      });
    }
    throw err;
  }

  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string } & T;
  if (!res.ok) {
    throw new ApiError(data.message ?? `Permintaan gagal (${res.status})`, res.status);
  }
  return data;
}

export const api = {
  me: () => request<{ ok: boolean; user: UserSession | null }>('/api/auth/me'),
  login: (payload: LoginInput) =>
    request<{ ok: boolean; user: UserSession }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () =>
    request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean; message: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  dashboard: () => request<{ ok: boolean } & GuruDashboardData>('/api/dashboard'),

  getGuruProfil: () => request<{ ok: boolean; profil: GuruProfil }>('/api/profil-guru'),

  listJurnal: (
    scope: 'mine' | 'all' = 'mine',
    periode?: { tahunPelajaran?: string; semester?: string },
  ) => {
    const qs = new URLSearchParams({ scope });
    if (periode?.tahunPelajaran) qs.set('tahunPelajaran', periode.tahunPelajaran);
    if (periode?.semester) qs.set('semester', periode.semester);
    return request<{ ok: boolean; items: JurnalItem[] }>(`/api/jurnal?${qs.toString()}`);
  },
  createJurnal: (payload: JurnalInput) =>
    request<{ ok: boolean; id: number; message: string }>('/api/jurnal', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateJurnal: (id: number, payload: JurnalInput) =>
    request<{ ok: boolean; message: string }>(`/api/jurnal/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteJurnal: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/jurnal/${id}`, {
      method: 'DELETE',
    }),

  listJadwal: (periode?: { tahunPelajaran?: string; semester?: string }) => {
    const qs = new URLSearchParams();
    if (periode?.tahunPelajaran) qs.set('tahunPelajaran', periode.tahunPelajaran);
    if (periode?.semester) qs.set('semester', periode.semester);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ ok: boolean; items: JadwalItem[] }>(`/api/jadwal${suffix}`);
  },

  listJamBelajar: () => request<{ ok: boolean; items: JamBelajarItem[] }>('/api/jam-belajar'),
  updateJamBelajar: (items: JamBelajarItem[]) =>
    request<{ ok: boolean; message: string }>('/api/admin/jam-belajar', {
      method: 'PUT',
      body: JSON.stringify({ items }),
    }),

  listSiswaByKelas: (kelas?: string, tahunPelajaran?: string) => {
    const qs = new URLSearchParams();
    if (kelas) qs.set('kelas', kelas);
    if (tahunPelajaran) qs.set('tahunPelajaran', tahunPelajaran);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ ok: boolean; items: SiswaItem[] }>(`/api/siswa${suffix}`);
  },
  createSiswaGuru: (payload: SiswaInput) =>
    request<{ ok: boolean; message: string }>('/api/siswa', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSiswaGuru: (id: number, payload: SiswaInput) =>
    request<{ ok: boolean; message: string }>(`/api/siswa/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSiswaGuru: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/siswa/${id}`, {
      method: 'DELETE',
    }),

  listPresensi: (periode?: { tahunPelajaran?: string; semester?: string }) => {
    const qs = new URLSearchParams();
    if (periode?.tahunPelajaran) qs.set('tahunPelajaran', periode.tahunPelajaran);
    if (periode?.semester) qs.set('semester', periode.semester);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ ok: boolean; items: PresensiSummaryItem[] }>(`/api/presensi${suffix}`);
  },
  getPresensiDetail: (id: number) =>
    request<{
      ok: boolean;
      id: number;
      tanggal: string;
      kelas: string;
      jamKe: string;
      students: (Omit<SiswaItem, 'status'> & { status: 'H' | 'S' | 'I' | 'A'; catatan: string })[];
    }>(`/api/presensi/${id}`),
  createPresensi: (payload: PresensiInput) =>
    request<{ ok: boolean; message: string }>('/api/presensi', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePresensi: (id: number, payload: PresensiInput) =>
    request<{ ok: boolean; message: string }>(`/api/presensi/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deletePresensi: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/presensi/${id}`, {
      method: 'DELETE',
    }),

  listBahanAjar: (periode?: { tahunPelajaran?: string; semester?: string }) => {
    const qs = new URLSearchParams();
    if (periode?.tahunPelajaran) qs.set('tahunPelajaran', periode.tahunPelajaran);
    if (periode?.semester) qs.set('semester', periode.semester);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ ok: boolean; items: BahanAjarItem[] }>(`/api/bahan-ajar${suffix}`);
  },
  createBahanAjar: (payload: BahanAjarInput) =>
    request<{ ok: boolean; message: string }>('/api/bahan-ajar', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateBahanAjar: (id: number, payload: BahanAjarInput) =>
    request<{ ok: boolean; message: string }>(`/api/bahan-ajar/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteBahanAjar: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/bahan-ajar/${id}`, {
      method: 'DELETE',
    }),

  listLkpd: (periode?: { tahunPelajaran?: string; semester?: string }) => {
    const qs = new URLSearchParams();
    if (periode?.tahunPelajaran) qs.set('tahunPelajaran', periode.tahunPelajaran);
    if (periode?.semester) qs.set('semester', periode.semester);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ ok: boolean; items: LkpdItem[] }>(`/api/lkpd${suffix}`);
  },
  createLkpd: (payload: LkpdInput) =>
    request<{ ok: boolean; message: string }>('/api/lkpd', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateLkpd: (id: number, payload: LkpdInput) =>
    request<{ ok: boolean; message: string }>(`/api/lkpd/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteLkpd: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/lkpd/${id}`, {
      method: 'DELETE',
    }),

  listPerencanaan: (periode?: { tahunPelajaran?: string; semester?: string }) => {
    const qs = new URLSearchParams();
    if (periode?.tahunPelajaran) qs.set('tahunPelajaran', periode.tahunPelajaran);
    if (periode?.semester) qs.set('semester', periode.semester);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ ok: boolean; items: DokumenModuleItem[] }>(`/api/perencanaan${suffix}`);
  },
  createPerencanaan: (payload: DokumenModuleInput) =>
    request<{ ok: boolean; message: string }>('/api/perencanaan', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePerencanaan: (id: number, payload: DokumenModuleInput) =>
    request<{ ok: boolean; message: string }>(`/api/perencanaan/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deletePerencanaan: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/perencanaan/${id}`, {
      method: 'DELETE',
    }),

  listPenilaian: (periode?: { tahunPelajaran?: string; semester?: string }) => {
    const qs = new URLSearchParams();
    if (periode?.tahunPelajaran) qs.set('tahunPelajaran', periode.tahunPelajaran);
    if (periode?.semester) qs.set('semester', periode.semester);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ ok: boolean; items: DokumenModuleItem[] }>(`/api/penilaian${suffix}`);
  },
  createPenilaian: (payload: DokumenModuleInput) =>
    request<{ ok: boolean; message: string }>('/api/penilaian', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePenilaian: (id: number, payload: DokumenModuleInput) =>
    request<{ ok: boolean; message: string }>(`/api/penilaian/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deletePenilaian: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/penilaian/${id}`, {
      method: 'DELETE',
    }),

  uploadFile: (file: File, kind: 'foto' | 'dokumen') => {
    const body = new FormData();
    body.append('kind', kind);
    body.append('file', file);
    return request<{ ok: boolean; url: string; name: string; message: string }>('/api/uploads', {
      method: 'POST',
      body,
    });
  },

  listNilai: (params?: { kelas?: string; mapel?: string; semester?: string; tahunPelajaran?: string }) => {
    const qs = new URLSearchParams();
    if (params?.kelas) qs.set('kelas', params.kelas);
    if (params?.mapel) qs.set('mapel', params.mapel);
    if (params?.semester) qs.set('semester', params.semester);
    if (params?.tahunPelajaran) qs.set('tahunPelajaran', params.tahunPelajaran);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ ok: boolean; items: NilaiSummaryItem[]; total?: number }>(`/api/nilai${suffix}`);
  },
  rekapNilai: (params?: { kelas?: string; mapel?: string; semester?: string; tahunPelajaran?: string }) => {
    const qs = new URLSearchParams();
    if (params?.kelas) qs.set('kelas', params.kelas);
    if (params?.mapel) qs.set('mapel', params.mapel);
    if (params?.semester) qs.set('semester', params.semester);
    if (params?.tahunPelajaran) qs.set('tahunPelajaran', params.tahunPelajaran);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<NilaiRekapResponse>(`/api/nilai/rekap${suffix}`);
  },
  getNilaiDetail: (id: number) => request<NilaiDetailResponse>(`/api/nilai/${id}`),
  createNilai: (payload: NilaiSaveInput) =>
    request<{ ok: boolean; id: number; message: string }>('/api/nilai', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateNilai: (id: number, payload: NilaiSaveInput) =>
    request<{ ok: boolean; message: string }>(`/api/nilai/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteNilai: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/nilai/${id}`, {
      method: 'DELETE',
    }),

  listKalender: () => request<{ ok: boolean; items: KalenderItem[] }>('/api/kalender'),
  createKalender: (payload: KalenderInput) =>
    request<{ ok: boolean; message: string }>('/api/kalender', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateKalender: (id: number, payload: KalenderInput) =>
    request<{ ok: boolean; message: string }>(`/api/kalender/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteKalender: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/kalender/${id}`, {
      method: 'DELETE',
    }),

  getProgram: (params: {
    jenis: 'prota' | 'prosem';
    tahunPelajaran: string;
    semester?: 'Ganjil' | 'Genap' | '';
    mapel: string;
    kelas: string;
  }) => {
    const query = new URLSearchParams({
      jenis: params.jenis,
      tahunPelajaran: params.tahunPelajaran,
      mapel: params.mapel,
      kelas: params.kelas,
    });
    if (params.semester) query.set('semester', params.semester);

    return request<{
      ok: boolean;
      program: ProgramData;
      items: ProgramItem[];
      kalender?: ProgramKalenderMeta;
    }>(
      `/api/program?${query.toString()}`,
    );
  },
  createProgramItem: (payload: ProgramItemCreateInput) =>
    request<{ ok: boolean; id: number; programId: number; message: string }>('/api/program/item', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProgramItem: (id: number, payload: ProgramItemInput) =>
    request<{ ok: boolean; message: string }>(`/api/program/item/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteProgramItem: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/program/item/${id}`, {
      method: 'DELETE',
    }),

  getPerangkat: (params: {
    jenis: 'atp' | 'modul' | 'kktp';
    tahunPelajaran: string;
    semester: 'Ganjil' | 'Genap';
    mapel: string;
    kelas: string;
  }) => {
    const query = new URLSearchParams({
      jenis: params.jenis,
      tahunPelajaran: params.tahunPelajaran,
      semester: params.semester,
      mapel: params.mapel,
      kelas: params.kelas,
    });

    return request<{ ok: boolean; items: PerangkatDokumen[] }>(
      `/api/perangkat?${query.toString()}`,
    );
  },
  savePerangkat: (payload: PerangkatSaveInput) =>
    request<{ ok: boolean; id: number; message: string }>('/api/perangkat', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deletePerangkat: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/perangkat/${id}`, {
      method: 'DELETE',
    }),

  listRpe: () => request<{ ok: boolean; items: RpeItem[] }>('/api/rpe'),
  createRpe: (payload: RpeInput) =>
    request<{ ok: boolean; message: string }>('/api/rpe', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateRpe: (id: number, payload: RpeInput) =>
    request<{ ok: boolean; message: string }>(`/api/rpe/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  generateRpe: (payload: {
    tahunPelajaran: string;
    semester: 'Ganjil' | 'Genap';
    timpa?: boolean;
  }) =>
    request<{ ok: boolean; message: string }>('/api/rpe/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  previewRpe: (payload: { tahunPelajaran: string; semester: 'Ganjil' | 'Genap'; bulan?: string }) =>
    request<RpePlanResult>('/api/rpe/hitung', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteRpe: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/rpe/${id}`, {
      method: 'DELETE',
    }),
  getRpeSettings: (params: { tahunPelajaran: string; semester: 'Ganjil' | 'Genap' }) =>
    request<{
      ok: boolean;
      /** JP/pekan efektif: JJM mapel, lalu jadwal, lalu JP manual. */
      jpPerPekan: number;
      jpManual: number;
      sumber: 'mapel' | 'jadwal' | 'manual';
      mapel: { nama: string; jjm: number } | null;
      jadwal: { jp: number; entri: number; mapel: number; kelas: number };
      selisihJadwal: boolean;
    }>(
      `/api/rpe/pengaturan?tahunPelajaran=${encodeURIComponent(params.tahunPelajaran)}&semester=${encodeURIComponent(params.semester)}`,
    ),
  saveRpeSettings: (payload: {
    tahunPelajaran: string;
    semester: 'Ganjil' | 'Genap';
    jpPerPekan: number;
  }) =>
    request<{ ok: boolean; message: string }>('/api/rpe/pengaturan', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminDashboard: () =>
    request<{ ok: boolean; stats: AdminDashboardStats }>('/api/admin/dashboard'),

  loginLogs: (limit = 20) =>
    request<{ ok: boolean; items: LoginLogItem[]; total: number }>(
      `/api/admin/login-logs?limit=${limit}`,
    ),

  listGuru: () => request<{ ok: boolean; items: GuruAccountItem[] }>('/api/admin/guru'),
  createGuru: (payload: GuruAccountInput) =>
    request<{ ok: boolean; message: string }>('/api/admin/guru', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateGuru: (id: number, payload: GuruAccountInput) =>
    request<{ ok: boolean; message: string }>(`/api/admin/guru/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteGuru: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/admin/guru/${id}`, {
      method: 'DELETE',
    }),

  listDaftarGuru: () => request<{ ok: boolean; items: DaftarGuruItem[] }>('/api/admin/daftar-guru'),
  createDaftarGuru: (payload: DaftarGuruInput) =>
    request<{ ok: boolean; message: string; username?: string; generatedPassword?: string }>(
      '/api/admin/daftar-guru',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  updateDaftarGuru: (id: number, payload: DaftarGuruInput) =>
    request<{ ok: boolean; message: string }>(`/api/admin/daftar-guru/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteDaftarGuru: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/admin/daftar-guru/${id}`, {
      method: 'DELETE',
    }),
  resetDaftarGuruPassword: (id: number, password?: string) =>
    request<{ ok: boolean; message: string; username: string; generatedPassword: string }>(
      `/api/admin/daftar-guru/${id}/reset-password`,
      {
        method: 'POST',
        body: JSON.stringify(password ? { password } : {}),
      },
    ),
  toggleDaftarGuruStatus: (id: number, status: 'Aktif' | 'Nonaktif') =>
    request<{ ok: boolean; message: string }>(`/api/admin/daftar-guru/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  importDaftarGuru: (rows: DaftarGuruInput[]) =>
    request<{ ok: boolean; message: string; inserted: number; skipped: number }>(
      '/api/admin/daftar-guru/import',
      {
        method: 'POST',
        body: JSON.stringify({ rows }),
      },
    ),

  listSiswa: (status?: string) =>
    request<{ ok: boolean; items: SiswaItem[] }>(
      status ? `/api/admin/siswa?status=${encodeURIComponent(status)}` : '/api/admin/siswa',
    ),
  importSiswa: (rows: SiswaInput[]) =>
    request<{ ok: boolean; message: string; inserted: number; skipped: number }>(
      '/api/admin/siswa/import',
      {
        method: 'POST',
        body: JSON.stringify({ rows }),
      },
    ),
  listSiswaRiwayat: (params?: { jenis?: string; q?: string }) => {
    const qs = new URLSearchParams();
    if (params?.jenis) qs.set('jenis', params.jenis);
    if (params?.q) qs.set('q', params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ ok: boolean; items: SiswaRiwayatItem[]; total?: number }>(`/api/admin/siswa/riwayat${suffix}`);
  },
  pindahKelasSiswa: (payload: SiswaPindahKelasInput) =>
    request<{ ok: boolean; message: string }>('/api/admin/siswa/pindah-kelas', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  naikKelasSiswa: (payload: SiswaNaikKelasInput) =>
    request<{ ok: boolean; message: string; updatedCount: number; skippedCount: number }>(
      '/api/admin/siswa/naik-kelas',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  updateSiswaStatus: (
    id: number,
    payload: { status: 'Aktif' | 'Mutasi' | 'Alumni'; kelas?: string; tahunPelajaran?: string; keterangan?: string },
  ) =>
    request<{ ok: boolean; message: string }>(`/api/admin/siswa/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  createSiswa: (payload: SiswaInput) =>
    request<{ ok: boolean; message: string }>('/api/admin/siswa', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSiswa: (id: number, payload: SiswaInput) =>
    request<{ ok: boolean; message: string }>(`/api/admin/siswa/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSiswa: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/admin/siswa/${id}`, {
      method: 'DELETE',
    }),

  createJadwal: (payload: JadwalInput) =>
    request<{ ok: boolean; message: string }>('/api/admin/jadwal', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateJadwal: (id: number, payload: JadwalInput) =>
    request<{ ok: boolean; message: string }>(`/api/admin/jadwal/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteJadwal: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/admin/jadwal/${id}`, {
      method: 'DELETE',
    }),

  getPublicLembagaProfil: () =>
    request<{ ok: boolean; profil: LembagaProfil }>('/api/lembaga/profil'),
  listPublicLembagaKelas: () =>
    request<{ ok: boolean; items: string[] }>('/api/lembaga/kelas'),
  listPublicLembagaMapel: () =>
    request<{ ok: boolean; items: LembagaMapelOption[] }>('/api/lembaga/mapel'),

  getLembagaProfil: () =>
    request<{ ok: boolean; profil: LembagaProfil }>('/api/admin/lembaga/profil'),
  updateLembagaProfil: (payload: Partial<LembagaProfilInput>) =>
    request<{ ok: boolean; message: string }>('/api/admin/lembaga/profil', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  syncLembagaProfil: () =>
    request<{ ok: boolean; message: string; profil: LembagaProfil }>('/api/admin/lembaga/profil/sync', {
      method: 'POST',
    }),

  getPengaturanAplikasi: () =>
    request<{ ok: boolean; pengaturan: PengaturanAplikasi }>('/api/admin/pengaturan'),
  updatePengaturanAplikasi: (payload: PengaturanAplikasiInput) =>
    request<{ ok: boolean; message: string }>('/api/admin/pengaturan', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listWaliKelasKelas: () =>
    request<{ ok: boolean; items: WaliKelasKelasItem[] }>('/api/wali-kelas/kelas'),
  getWaliKelasRekap: (params?: { kelas?: string; semester?: string; tahunPelajaran?: string }) => {
    const qs = new URLSearchParams();
    if (params?.kelas) qs.set('kelas', params.kelas);
    if (params?.semester) qs.set('semester', params.semester);
    if (params?.tahunPelajaran) qs.set('tahunPelajaran', params.tahunPelajaran);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<WaliKelasRekapResponse>(`/api/wali-kelas/rekap${suffix}`);
  },
  createWaliKelasCatatan: (payload: WaliKelasCatatanInput) =>
    request<{ ok: boolean; id: number; message: string }>('/api/wali-kelas/catatan', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateWaliKelasCatatan: (id: number, payload: WaliKelasCatatanInput) =>
    request<{ ok: boolean; message: string }>(`/api/wali-kelas/catatan/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteWaliKelasCatatan: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/wali-kelas/catatan/${id}`, {
      method: 'DELETE',
    }),

  listLembagaMapel: () =>
    request<{ ok: boolean; items: LembagaMapelItem[] }>('/api/admin/lembaga/mapel'),
  createLembagaMapel: (payload: LembagaMapelInput) =>
    request<{ ok: boolean; message: string }>('/api/admin/lembaga/mapel', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateLembagaMapel: (id: number, payload: LembagaMapelInput) =>
    request<{ ok: boolean; message: string }>(`/api/admin/lembaga/mapel/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteLembagaMapel: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/admin/lembaga/mapel/${id}`, {
      method: 'DELETE',
    }),
  syncLembagaMapel: (kurikulum: string) =>
    request<{ ok: boolean; message: string }>('/api/admin/lembaga/mapel/sync', {
      method: 'POST',
      body: JSON.stringify({ kurikulum }),
    }),
  reorderLembagaMapel: (id: number, direction: 'up' | 'down') =>
    request<{ ok: boolean }>(`/api/admin/lembaga/mapel/${id}/reorder`, {
      method: 'POST',
      body: JSON.stringify({ direction }),
    }),

  listLembagaKelas: () =>
    request<{ ok: boolean; items: LembagaKelasItem[] }>('/api/admin/lembaga/kelas'),
  createLembagaKelas: (payload: LembagaKelasInput) =>
    request<{ ok: boolean; message: string }>('/api/admin/lembaga/kelas', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  bulkCreateLembagaKelas: (payload: LembagaKelasBulkInput) =>
    request<{ ok: boolean; message: string; inserted: number; skipped: number }>(
      '/api/admin/lembaga/kelas/bulk',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  updateLembagaKelas: (id: number, payload: LembagaKelasInput) =>
    request<{ ok: boolean; message: string }>(`/api/admin/lembaga/kelas/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteLembagaKelas: (id: number) =>
    request<{ ok: boolean; message: string }>(`/api/admin/lembaga/kelas/${id}`, {
      method: 'DELETE',
    }),
};
