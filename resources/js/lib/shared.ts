import { z } from 'zod';

const LOCAL_UPLOAD_PATH_RE = /^\/api\/uploads\/(?:foto|dokumen)\/[a-zA-Z0-9_.-]+$/i;

/** Memastikan URL eksternal hanya memakai skema http(s):// atau path unggahan lokal aman. */
export function safeHttpUrl(raw?: string | null): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  if (LOCAL_UPLOAD_PATH_RE.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

const optionalHttpUrlSchema = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((val) => val === '' || /^https?:\/\/.+/i.test(val) || LOCAL_UPLOAD_PATH_RE.test(val), {
    message: 'Tautan harus diawali http://, https://, atau berupa file unggahan lokal.',
  });

const optionalSafePhotoUrlSchema = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((val) => val === '' || /^(?:https?:\/\/.+|\/[^/].*)$/i.test(val), {
    message: 'URL foto harus diawali http(s):// atau path lokal /.',
  });

export const MAPEL_OPTIONS = [
  "Al-Qur'an Hadis",
  'Akidah Akhlak',
  'Fiqih',
  'Sejarah Kebudayaan Islam (SKI)',
  'Bahasa Arab',
  'Matematika',
  'Bahasa Indonesia',
  'Bahasa Inggris',
  'IPA',
  'IPS',
  'PKn',
  'PJOK',
  'Seni Budaya',
  'Informatika',
  'Muatan Lokal',
] as const;

export const KELAS_OPTIONS = [
  'VII-A',
  'VII-B',
  'VIII-A',
  'VIII-B',
  'IX-A',
  'IX-B',
] as const;

export const JAM_KE_OPTIONS = [
  'Jam ke-1',
  'Jam ke-2',
  'Jam ke-3',
  'Jam ke-4',
  'Jam ke-5',
  'Jam ke-6',
  'Jam ke-7',
  'Jam ke-8',
] as const;

export const BAHAN_AJAR_OPTIONS = [
  'Buku Teks Utama Kemenag',
  'Modul Ajar / Handout Pendamping',
  'Salindia (PPT) / Video Pembelajaran',
  'Alat Peraga / Media Konkret',
  'Sumber Belajar Digital / Internet',
] as const;

export const LKPD_OPTIONS = [
  'Menggunakan LKPD Cetak',
  'Menggunakan LKPD Digital (Google Form/Quizizz/dll.)',
  'Tidak menggunakan LKPD (Praktik/Ceramah/Asesmen)',
] as const;

export const STATUS_KBM_OPTIONS = [
  'Terlaksana sesuai rencana',
  'Terlaksana sebagian (dilanjutkan pertemuan berikutnya)',
  'Tertunda (kegiatan madrasah/kendala teknis)',
] as const;

export const HARI_OPTIONS = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export const USER_ROLE_OPTIONS = ['guru', 'wali_kelas', 'waka', 'admin'] as const;
export type UserRole = (typeof USER_ROLE_OPTIONS)[number];

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  guru: 'Guru',
  wali_kelas: 'Wali Kelas',
  waka: 'Waka',
  admin: 'Admin',
};

export const JENIS_BAHAN_OPTIONS = [
  'Buku Teks Utama Kemenag',
  'Modul Pendamping / Handout',
  'Salindia (PPT)',
  'Video / Sumber Digital',
  'Alat Peraga / Media Lainnya',
] as const;

export const JENIS_LKPD_OPTIONS = [
  'LKPD Cetak',
  'LKPD Digital (Google Form/Quizizz)',
  'Lembar Praktik / Proyek',
] as const;

export const PERENCANAAN_JENIS_OPTIONS = [
  'Program Tahunan',
  'Program Semester',
  'CP & Alur Tujuan Pembelajaran (ATP)',
  'Modul Ajar / RPP',
  'Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)',
] as const;

export const PENILAIAN_JENIS_OPTIONS = [
  'Asesmen Diagnostik',
  'Asesmen Formatif',
  'Asesmen Sumatif / PTS / PAS',
  'Rubrik & Instrumen Penilaian',
] as const;

export const KALENDER_KATEGORI_OPTIONS = [
  'Hari Efektif',
  'Hari Libur / Cuti',
  'Ujian / Asesmen',
  'Kegiatan Madrasah',
] as const;

export const SEMESTER_OPTIONS = ['Ganjil', 'Genap'] as const;

/** Bulan tiap semester untuk matriks Program Semester & hitungan pekan. */
export const SEMESTER_MONTHS: Record<'Ganjil' | 'Genap', readonly string[]> = {
  Ganjil: ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
  Genap: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni'],
};

/** Pekan standar yang ditampilkan pada matriks Program Semester. */
export const PEKAN_OPTIONS = [1, 2, 3, 4, 5] as const;

export const DOKUMEN_SEMESTER_OPTIONS = ['Ganjil', 'Genap', 'Ganjil & Genap'] as const;

export const TAHUN_PELAJARAN_OPTIONS = ['2025/2026', '2026/2027', '2027/2028'] as const;

export const BULAN_OPTIONS = [
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
] as const;

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username wajib diisi.'),
  password: z.string().trim().min(1, 'Password wajib diisi.'),
  recaptchaToken: z.string().optional().default(''),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().trim().min(1, 'Password saat ini wajib diisi.'),
  newPassword: z.string().trim().min(6, 'Password baru minimal 6 karakter.'),
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const jurnalInputSchema = z
  .object({
    tanggal: z.string().trim().min(1, 'Tanggal Pelaksanaan wajib diisi.'),
    mapel: z.string().trim().optional().default(''),
    kelas: z.string().trim().min(1, 'Kelas / Rombel wajib dipilih.'),
    jamKe: z.array(z.string().trim().min(1)).min(1, 'Pilih minimal 1 Jam Pelajaran Ke-.'),
    tujuanPembelajaran: z
      .string()
      .trim()
      .min(2, 'Materi / TP yang diajarkan wajib diisi.'),
    bahanAjar: z.array(z.string().trim()).optional().default([]),
    bahanAjarLainnya: z.string().trim().optional().default(''),
    lkpd: z.string().trim().optional().default(''),
    tautan: z
      .string()
      .trim()
      .refine(
        (val) => !val || /^https?:\/\/.+/i.test(val),
        'Tautan dokumen harus berupa URL valid (diawali http:// atau https://).',
      )
      .optional()
      .default(''),
    totalSiswa: z.coerce.number().int().min(0).optional().default(0),
    siswaHadir: z.coerce.number().int().min(0).optional().default(0),
    daftarTidakHadir: z
      .string()
      .trim()
      .min(1, 'Siswa Tidak Hadir wajib diisi (tulis "Nihil" jika hadir semua).'),
    statusKeterlaksanaan: z
      .string()
      .trim()
      .min(1, 'Status KBM wajib dipilih.'),
    catatanKhusus: z.string().trim().optional().default(''),
  })
  .refine((data) => data.totalSiswa === 0 || data.siswaHadir <= data.totalSiswa, {
    message: 'Jumlah Siswa Hadir tidak boleh melebihi Jumlah Total Siswa.',
    path: ['siswaHadir'],
  });

export type JurnalInput = z.infer<typeof jurnalInputSchema>;

export function computeTidakHadir(totalSiswa: number, siswaHadir: number): number {
  if (!Number.isFinite(totalSiswa) || !Number.isFinite(siswaHadir)) return 0;
  return Math.max(0, totalSiswa - siswaHadir);
}

export const guruAccountSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username minimal 3 karakter.')
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username hanya boleh huruf, angka, titik, atau garis bawah.'),
  password: z.string().trim().optional().default(''),
  nama: z.string().trim().min(2, 'Nama lengkap wajib diisi.'),
  mapel: z.string().trim().optional().default('-'),
  role: z.enum(USER_ROLE_OPTIONS).default('guru'),
  status: z.enum(['Aktif', 'Nonaktif']).default('Aktif'),
});

export type GuruAccountInput = z.infer<typeof guruAccountSchema>;

export const PENDIDIKAN_GURU_OPTIONS = [
  'SMA/MA',
  'D1',
  'D2',
  'D3',
  'D4/S1',
  'S2',
  'S3',
] as const;

export const DAFTAR_GURU_JABATAN_OPTIONS = [
  'Guru Mata Pelajaran',
  'Wali Kelas',
  'Wakil Kepala Madrasah',
  'Kepala Madrasah',
] as const;

export const daftarGuruSchema = z.object({
  nuptkNik: z
    .string()
    .trim()
    .min(3, 'NUPTK/NIK wajib diisi minimal 3 karakter sebagai username login.')
    .regex(
      /^[a-zA-Z0-9_.-]+$/,
      'NUPTK/NIK hanya boleh berisi huruf, angka, titik, strip, atau garis bawah.',
    ),
  nip: z.string().trim().optional().default(''),
  nama: z.string().trim().min(2, 'Nama guru wajib diisi.'),
  jk: z.enum(['L', 'P', '']).optional().default(''),
  pendidikan: z.string().trim().optional().default(''),
  tempatLahir: z.string().trim().optional().default(''),
  tanggalLahir: z.string().trim().optional().default(''),
  waliKelas: z.string().trim().optional().default(''),
  fotoUrl: optionalSafePhotoUrlSchema,
  password: z.string().trim().optional().default(''),
  mapel: z.string().trim().optional().default('-'),
  jabatan: z.string().trim().optional().default('Guru Mata Pelajaran'),
  status: z.enum(['Aktif', 'Nonaktif']).optional().default('Aktif'),
});

export type DaftarGuruInput = z.input<typeof daftarGuruSchema>;

export const siswaSchema = z.object({
  kelas: z.string().trim().min(1, 'Kelas wajib diisi.'),
  nis: z.string().trim().optional().default('-'),
  nisn: z.string().trim().optional().default(''),
  nama: z.string().trim().min(2, 'Nama siswa wajib diisi.'),
  jk: z.enum(['L', 'P']).default('L'),
  tempatLahir: z.string().trim().optional().default(''),
  tanggalLahir: z.string().trim().optional().default(''),
  status: z.enum(['Aktif', 'Mutasi', 'Alumni']).optional().default('Aktif'),
  fotoUrl: optionalSafePhotoUrlSchema,
});

export type SiswaInput = z.input<typeof siswaSchema>;

export const jadwalSchema = z.object({
  guruNama: z.string().trim().optional().default(''),
  hari: z.string().trim().min(1, 'Hari wajib dipilih.'),
  jamKe: z.string().trim().min(1, 'Jam ke- wajib diisi.'),
  kelas: z.string().trim().min(1, 'Kelas wajib dipilih.'),
  mapel: z.string().trim().optional().default(''),
  keterangan: z.string().trim().optional().default(''),
});

export type JadwalInput = z.infer<typeof jadwalSchema>;

export interface JadwalConflict {
  type: 'guru' | 'kelas';
  item: JadwalItem;
  slots: number[];
  message: string;
}

export function parseJamSlots(raw: string): number[] {
  const cleaned = raw
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b\d{1,2}[.:]\d{2}(?:\s*-\s*\d{1,2}[.:]\d{2})?\b/g, ' ')
    .replace(/jam\s*(?:ke)?\s*-?/gi, ' ');

  const slots = new Set<number>();
  const rangeRe = /\b(\d{1,2})\s*-\s*(\d{1,2})\b/g;
  const withoutRanges = cleaned.replace(rangeRe, (_full, aRaw: string, bRaw: string) => {
    const start = Number(aRaw);
    const end = Number(bRaw);
    if (start >= 1 && end <= 12 && start <= end) {
      for (let n = start; n <= end; n++) slots.add(n);
    }
    return ' ';
  });

  const singleRe = /\b(\d{1,2})\b/g;
  for (const match of withoutRanges.matchAll(singleRe)) {
    const n = Number(match[1]);
    if (n >= 1 && n <= 12) slots.add(n);
  }

  return Array.from(slots).sort((a, b) => a - b);
}

export function formatJamSlots(slots: number[]): string {
  const unique = Array.from(new Set(slots.filter((n) => n >= 1 && n <= 12))).sort((a, b) => a - b);
  return unique.map((n) => `Jam ke-${n}`).join(', ');
}

export const TOTAL_JAM_PELAJARAN = 8;

export interface JamBelajarItem {
  hari: string;
  jamMasuk: string;
  jamPulang: string;
}

export function formatJamClock(value: string): string {
  return /^\d{2}:\d{2}$/.test(value) ? value.replace(':', '.') : value;
}

function jamToMinutes(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const jam = Number(match[1]);
  const menit = Number(match[2]);
  if (jam > 23 || menit > 59) return null;
  return jam * 60 + menit;
}

export function formatJamDayRange(item: Pick<JamBelajarItem, 'jamMasuk' | 'jamPulang'> | undefined): string {
  if (!item) return '';
  const masuk = formatJamClock(item.jamMasuk);
  const pulang = formatJamClock(item.jamPulang);
  return masuk && pulang ? `${masuk}–${pulang}` : '';
}

/**
 * Membagi rentang jam masuk–pulang sekolah menjadi 8 jam pelajaran
 * dengan batas waktu dibulatkan ke 5 menit terdekat.
 */
export function buildJamSlotRanges(masuk: string, pulang: string): string[] {
  const start = jamToMinutes(masuk);
  const end = jamToMinutes(pulang);
  if (start === null || end === null || end <= start) return [];

  const step = (end - start) / TOTAL_JAM_PELAJARAN;
  const boundaries: number[] = [];
  for (let i = 0; i <= TOTAL_JAM_PELAJARAN; i++) {
    boundaries.push(Math.round((start + step * i) / 5) * 5);
  }

  const fmt = (mins: number) =>
    `${String(Math.floor(mins / 60)).padStart(2, '0')}.${String(mins % 60).padStart(2, '0')}`;

  return Array.from(
    { length: TOTAL_JAM_PELAJARAN },
    (_, i) => `${fmt(boundaries[i]!)}–${fmt(boundaries[i + 1]!)}`,
  );
}

export function findJadwalConflicts(
  candidate: Pick<JadwalItem, 'guruNama' | 'hari' | 'jamKe' | 'kelas'>,
  existing: JadwalItem[],
  ignoreId?: number,
): JadwalConflict[] {
  const norm = (s: string) => s.trim().toLowerCase();
  const candHari = norm(candidate.hari);
  const candGuru = norm(candidate.guruNama);
  const candKelas = norm(candidate.kelas);
  const candSlots = parseJamSlots(candidate.jamKe);
  const conflicts: JadwalConflict[] = [];

  for (const item of existing) {
    if (ignoreId !== undefined && item.id === ignoreId) continue;
    if (norm(item.hari) !== candHari) continue;

    const itemSlots = parseJamSlots(item.jamKe);
    let overlap: number[] = [];
    if (candSlots.length > 0 && itemSlots.length > 0) {
      overlap = candSlots.filter((n) => itemSlots.includes(n));
      if (overlap.length === 0) continue;
    } else if (norm(candidate.jamKe) !== norm(item.jamKe)) {
      continue;
    }

    if (candGuru && candGuru !== '-' && norm(item.guruNama) === candGuru) {
      conflicts.push({
        type: 'guru',
        item,
        slots: overlap,
        message: `Bentrok Guru: ${item.guruNama} sudah mengajar kelas ${item.kelas} (${item.mapel}) pada ${item.hari} (${item.jamKe}).`,
      });
    }

    if (candKelas && norm(item.kelas) === candKelas) {
      conflicts.push({
        type: 'kelas',
        item,
        slots: overlap,
        message: `Bentrok Kelas: Kelas ${item.kelas} sudah dijadwalkan bersama ${item.guruNama} (${item.mapel}) pada ${item.hari} (${item.jamKe}).`,
      });
    }
  }

  return conflicts;
}

export const presensiEntrySchema = z.object({
  nis: z.string().trim().default('-'),
  nama: z.string().trim().min(1),
  status: z.enum(['H', 'S', 'I', 'A']).default('H'),
  catatan: z.string().trim().optional().default(''),
});

export const presensiSchema = z.object({
  tanggal: z.string().trim().min(1, 'Tanggal wajib diisi.'),
  kelas: z.string().trim().min(1, 'Kelas wajib dipilih.'),
  jamKe: z.string().trim().min(1, 'Jam ke- wajib diisi.'),
  entries: z.array(presensiEntrySchema).min(1, 'Daftar siswa kelas tidak boleh kosong.'),
});

export type PresensiInput = z.infer<typeof presensiSchema>;

export const bahanAjarDataSchema = z.object({
  alokasi: z.string().trim().optional().default(''),
  tujuan: z.string().trim().optional().default(''),
  uraian: z.string().trim().optional().default(''),
  rangkuman: z.string().trim().optional().default(''),
  sumber: z.string().trim().optional().default(''),
});

export type BahanAjarData = z.infer<typeof bahanAjarDataSchema>;

export const bahanAjarSchema = z.object({
  kelas: z.string().trim().min(1, 'Kelas wajib dipilih.'),
  tahunPelajaran: z.string().trim().optional(),
  semester: z.string().trim().optional(),
  judul: z.string().trim().min(2, 'Judul materi wajib diisi.'),
  jenis: z.string().trim().min(1, 'Jenis bahan ajar wajib dipilih.'),
  tautan: optionalHttpUrlSchema,
  keterangan: z.string().trim().optional().default(''),
  data: bahanAjarDataSchema.optional(),
});

export type BahanAjarInput = z.infer<typeof bahanAjarSchema>;

export const lkpdDataSchema = z.object({
  alokasi: z.string().trim().optional().default(''),
  tujuan: z.string().trim().optional().default(''),
  alatBahan: z.string().trim().optional().default(''),
  langkahKerja: z.string().trim().optional().default(''),
  pertanyaan: z.string().trim().optional().default(''),
  kesimpulan: z.string().trim().optional().default(''),
});

export type LkpdData = z.infer<typeof lkpdDataSchema>;

export const lkpdSchema = z.object({
  kelas: z.string().trim().min(1, 'Kelas wajib dipilih.'),
  tahunPelajaran: z.string().trim().optional(),
  semester: z.string().trim().optional(),
  judul: z.string().trim().min(2, 'Judul LKPD wajib diisi.'),
  jenis: z.string().trim().min(1, 'Jenis LKPD wajib dipilih.'),
  tautan: optionalHttpUrlSchema,
  deskripsi: z.string().trim().optional().default(''),
  data: lkpdDataSchema.optional(),
});

export type LkpdInput = z.infer<typeof lkpdSchema>;

export const dokumenModuleSchema = z.object({
  jenis: z.string().trim().min(1, 'Jenis dokumen wajib dipilih.'),
  kelas: z.string().trim().min(1, 'Kelas / Fase wajib diisi.'),
  semester: z.string().trim().default('Ganjil'),
  tahun: z.string().trim().default('2026/2027'),
  tautan: optionalHttpUrlSchema,
  keterangan: z.string().trim().optional().default(''),
});

export type DokumenModuleInput = z.infer<typeof dokumenModuleSchema>;

export const kalenderSchema = z
  .object({
    tanggalMulai: z.string().trim().min(1, 'Tanggal mulai wajib diisi.'),
    tanggalSelesai: z.string().trim().optional().default(''),
    judul: z.string().trim().min(2, 'Judul kegiatan wajib diisi.'),
    kategori: z.string().trim().min(1, 'Kategori wajib dipilih.'),
    keterangan: z.string().trim().optional().default(''),
  })
  .refine(
    (d) => !d.tanggalSelesai || d.tanggalSelesai >= d.tanggalMulai,
    { message: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.', path: ['tanggalSelesai'] },
  );

export type KalenderInput = z.infer<typeof kalenderSchema>;

export const rpeSchema = z
  .object({
    tahunPelajaran: z.string().trim().min(1, 'Tahun pelajaran wajib diisi.'),
    semester: z.enum(['Ganjil', 'Genap']),
    bulan: z.string().trim().min(1, 'Bulan wajib dipilih.'),
    jumlahPekan: z.coerce.number().int().min(0),
    pekanTidakEfektif: z.coerce.number().int().min(0),
    keterangan: z.string().trim().optional().default(''),
  })
  .refine((d) => d.pekanTidakEfektif <= d.jumlahPekan, {
    message: 'Pekan tidak efektif tidak boleh melebihi jumlah pekan.',
    path: ['pekanTidakEfektif'],
  });

export type RpeInput = z.infer<typeof rpeSchema>;

export const generateRpeSchema = z.object({
  tahunPelajaran: z.string().trim().min(1),
  semester: z.enum(['Ganjil', 'Genap']),
});

export interface UserSession {
  id: number;
  username: string;
  nama: string;
  mapel: string;
  role: UserRole;
  jabatan: string;
  /** Nama kelas yang dibina sebagai wali kelas (dari lembaga_kelas). */
  kelasBinaan?: string[];
}

/** Profil lengkap guru: akun login + data kepegawaian dari tabel data_guru. */
export interface GuruProfil extends UserSession {
  status: 'Aktif' | 'Nonaktif';
  nuptkNik: string;
  nip: string;
  jk: 'L' | 'P' | '';
  pendidikan: string;
  tempatLahir: string;
  tanggalLahir: string;
  waliKelas: string;
  fotoUrl: string;
}

export interface JurnalItem {
  id: number;
  createdAt: string;
  username: string;
  namaGuru: string;
  tanggal: string;
  mapel: string;
  kelas: string;
  jamKe: string;
  tujuanPembelajaran: string;
  bahanAjar: string;
  lkpd: string;
  tautan: string;
  totalSiswa: number;
  siswaHadir: number;
  siswaTidakHadir: number;
  daftarTidakHadir: string;
  statusKeterlaksanaan: string;
  catatanKhusus: string;
}

export interface GuruAccountItem {
  id: number;
  username: string;
  nama: string;
  mapel: string;
  role: UserRole;
  status: 'Aktif' | 'Nonaktif';
  createdAt: string;
}

export interface SiswaItem {
  id: number;
  kelas: string;
  nis: string;
  nisn: string;
  nama: string;
  jk: 'L' | 'P';
  tempatLahir: string;
  tanggalLahir: string;
  status: 'Aktif' | 'Mutasi' | 'Alumni';
  fotoUrl: string;
  tahunPelajaran?: string;
}

export interface JadwalItem {
  id: number;
  guruNama: string;
  hari: string;
  jamKe: string;
  kelas: string;
  mapel: string;
  keterangan: string;
  waliKelas: string;
  tahunPelajaran?: string;
  semester?: string;
}

export interface PresensiSummaryItem {
  id: number;
  namaGuru?: string;
  tanggal: string;
  mapel: string;
  kelas: string;
  jamKe: string;
  total: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  keterangan: string;
}

export interface BahanAjarItem {
  id: number;
  namaGuru: string;
  mapel: string;
  kelas: string;
  tahunPelajaran?: string;
  semester?: string;
  judul: string;
  jenis: string;
  tautan: string;
  keterangan: string;
  data: BahanAjarData;
}

export interface LkpdItem {
  id: number;
  namaGuru: string;
  mapel: string;
  kelas: string;
  tahunPelajaran?: string;
  semester?: string;
  judul: string;
  jenis: string;
  tautan: string;
  deskripsi: string;
  data: LkpdData;
}

export interface DokumenModuleItem {
  id: number;
  namaGuru: string;
  mapel: string;
  jenis: string;
  kelas: string;
  semester: string;
  tahun: string;
  tautan: string;
  keterangan: string;
}

export interface LembagaMapelOption {
  nama: string;
  jjm: number;
}

export interface ProgramItem {
  id: number;
  urutan: number;
  elemen: string;
  tujuanPembelajaran: string;
  materiPokok: string;
  alokasiJp: number;
  /** Ganjil/Genap untuk Prota; kosong untuk Prosem. */
  semesterItem: string;
  /** Bulan → daftar pekan (1..5) yang dipakai pada Prosem. */
  distribusi: Record<string, number[]>;
  keterangan: string;
}

export interface ProgramData {
  id: number | null;
  jenis: 'prota' | 'prosem';
  tahunPelajaran: string;
  semester: 'Ganjil' | 'Genap' | '';
  mapel: string;
  kelas: string;
}

export interface ProgramItemInput {
  elemen: string;
  tujuanPembelajaran: string;
  materiPokok: string;
  alokasiJp: number;
  semesterItem: string;
  distribusi: Record<string, number[]>;
  keterangan: string;
}

export interface ProgramItemCreateInput extends ProgramItemInput {
  jenis: 'prota' | 'prosem';
  tahunPelajaran: string;
  /** Semester program; dipakai Prosem. */
  semester: 'Ganjil' | 'Genap' | '';
  mapel: string;
  kelas: string;
}

export type ProgramWeekStatus = 'efektif' | 'libur' | 'ujian' | 'kegiatan' | 'none';

export interface ProgramKalenderWeek {
  pekan: number;
  exists: boolean;
  start: string | null;
  end: string | null;
  status: ProgramWeekStatus;
  efektif: boolean;
  label: string;
  agendas: string[];
}

export interface ProgramKalenderMonth {
  bulan: string;
  jumlahPekan: number;
  pekanTidakEfektif: number;
  pekanEfektif: number;
  weeks: ProgramKalenderWeek[];
}

export interface ProgramKalenderSummary {
  jumlahPekan: number;
  pekanTidakEfektif: number;
  pekanEfektif: number;
  kuotaJp: number;
  sumber: 'rpe' | 'kalender' | 'campuran';
}

export interface ProgramKalenderAgenda {
  judul: string;
  kategori: string;
  tanggalMulai: string;
  tanggalSelesai: string;
}

export interface ProgramKalenderMeta {
  jpPerPekan: number;
  semester?: 'Ganjil' | 'Genap';
  summary: ProgramKalenderSummary;
  ganjil?: ProgramKalenderSummary;
  genap?: ProgramKalenderSummary;
  months?: ProgramKalenderMonth[];
  agendas?: ProgramKalenderAgenda[];
}

export type PerangkatJenis = 'atp' | 'modul' | 'kktp';

export const FASE_OPTIONS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
export type FaseOption = (typeof FASE_OPTIONS)[number];

export interface AtpItem {
  elemen: string;
  capaianPembelajaran: string;
  tujuanPembelajaran: string;
  alokasiJp: number;
  keterangan: string;
}

export interface AtpData {
  items: AtpItem[];
}

export interface KktpItem {
  tujuanPembelajaran: string;
  kriteria: string;
  perluBimbingan: string;
  cukup: string;
  baik: string;
  sangatBaik: string;
  tindakLanjut: string;
}

export interface KktpData {
  items: KktpItem[];
}

export interface ModulAjarData {
  alokasiWaktu: string;
  jumlahPertemuan: string;
  kompetensiAwal: string;
  profilPelajar: string;
  saranaPrasarana: string;
  targetPesertaDidik: string;
  modelPembelajaran: string;
  tujuanPembelajaran: string;
  pemahamanBermakna: string;
  pertanyaanPemantik: string;
  kegiatanPendahuluan: string;
  kegiatanInti: string;
  kegiatanPenutup: string;
  asesmen: string;
  pengayaan: string;
  remedial: string;
  refleksi: string;
  lampiranLkpd: string;
  lampiranBahan: string;
  glosarium: string;
  daftarPustaka: string;
}

export interface PerangkatDokumen<T = unknown> {
  id: number;
  jenis: PerangkatJenis;
  judul: string;
  tahunPelajaran: string;
  semester: string;
  mapel: string;
  kelas: string;
  fase: string;
  data: T;
  updatedAt: string;
}

export interface PerangkatSaveInput<T = unknown> {
  id?: number | null;
  jenis: PerangkatJenis;
  tahunPelajaran: string;
  semester: 'Ganjil' | 'Genap';
  mapel: string;
  kelas: string;
  fase: string;
  judul: string;
  data: T;
}

export interface KalenderItem {
  id: number;
  tanggalMulai: string;
  tanggalSelesai: string;
  judul: string;
  kategori: string;
  keterangan: string;
  /** Admin selalu true; guru true hanya untuk agenda miliknya sendiri. */
  bisaEdit: boolean;
}

export interface RpeItem {
  id: number;
  tahunPelajaran: string;
  semester: 'Ganjil' | 'Genap';
  bulan: string;
  jumlahPekan: number;
  pekanTidakEfektif: number;
  pekanEfektif: number;
  keterangan: string;
}

export interface RpePlanAgenda {
  judul: string;
  kategori: string;
  tanggalMulai: string;
  tanggalSelesai: string;
}

export interface RpePlanItem {
  bulan: string;
  jumlahPekan: number;
  pekanTidakEfektif: number;
  pekanEfektif: number;
  keterangan: string;
  agenda: RpePlanAgenda[];
}

export interface RpePlanResult {
  ok: boolean;
  items: RpePlanItem[];
  totalPekan: number;
  totalTidakEfektif: number;
  totalEfektif: number;
}

export interface GuruDashboardData {
  counts: {
    jadwal: number;
    jurnal: number;
    presensi: number;
    bahan: number;
    lkpd: number;
    perencanaan: number;
    kalender: number;
    rpe: number;
    penilaian: number;
  };
  recentJurnal: JurnalItem[];
}

export interface AdminDashboardStats {
  guru: number;
  daftarGuru: number;
  siswa: number;
  kalender: number;
  jadwal: number;
}

export interface LoginLogItem {
  id: number;
  userId: number | null;
  username: string;
  nama: string;
  role: UserRole;
  ipAddress: string | null;
  loggedInAt: string;
  loggedOutAt: string | null;
}

export interface DaftarGuruItem {
  id: number;
  nuptkNik: string;
  nip: string;
  nama: string;
  jk: 'L' | 'P' | '';
  pendidikan: string;
  tempatLahir: string;
  tanggalLahir: string;
  waliKelas: string;
  fotoUrl: string;
  mapel: string;
  jabatan: string;
  status: 'Aktif' | 'Nonaktif';
  createdAt: string;
}

export const lembagaProfilSchema = z.object({
  namaMadrasah: z.string().trim().min(2, 'Nama madrasah wajib diisi.'),
  logoUrl: z.string().trim().optional().default(''),
  nsm: z.string().trim().optional().default(''),
  npsn: z.string().trim().optional().default(''),
  alamat: z.string().trim().optional().default(''),
  kecamatan: z.string().trim().optional().default(''),
  kabupatenKota: z.string().trim().optional().default(''),
  provinsi: z.string().trim().optional().default(''),
  telepon: z.string().trim().optional().default(''),
  email: z.string().trim().optional().default(''),
  kepalaMadrasah: z.string().trim().optional().default(''),
  nipKepala: z.string().trim().optional().default(''),
  tahunPelajaranAktif: z.string().trim().min(4, 'Tahun pelajaran wajib dipilih.'),
  semesterAktif: z.enum(['Ganjil', 'Genap']).default('Ganjil'),
  recaptchaAktif: z.boolean().optional().default(false),
  recaptchaSiteKey: z.string().trim().optional().default(''),
});

export type LembagaProfilInput = z.input<typeof lembagaProfilSchema>;
export type LembagaProfil = z.infer<typeof lembagaProfilSchema>;

export const SISTEM_PENILAIAN_OPTIONS = [
  { value: 'paket', label: 'Sistem Paket', suffix: 'Paket' },
  { value: 'kredit', label: 'Sistem Kredit', suffix: 'Kredit' },
] as const;

export const pengaturanAplikasiSchema = z.object({
  tahunPelajaranAktif: z.string().trim().min(4, 'Tahun ajaran wajib dipilih.'),
  sistemPenilaian: z.enum(['paket', 'kredit']).default('paket'),
  semesterAktif: z.enum(['Ganjil', 'Genap']).default('Ganjil'),
  fiturMobile: z.boolean().default(false),
  recaptchaAktif: z.boolean().default(false),
  recaptchaSiteKey: z.string().trim().max(255, 'Site Key maksimal 255 karakter.').optional().default(''),
  recaptchaSecretKey: z.string().trim().max(150, 'Secret Key maksimal 150 karakter.').optional().default(''),
  recaptchaSecretConfigured: z.boolean().optional(),
});

export type PengaturanAplikasiInput = z.input<typeof pengaturanAplikasiSchema>;
export type PengaturanAplikasi = z.infer<typeof pengaturanAplikasiSchema>;

export const MAPEL_KELOMPOK_OPTIONS = ['Umum', 'PAI', 'Bahasa', 'Muatan Lokal'] as const;
export const MAPEL_KURIKULUM_OPTIONS = ['Kurikulum Merdeka', 'K13'] as const;

export const lembagaMapelSchema = z.object({
  kode: z
    .string()
    .trim()
    .min(1, 'Nama singkat / kode mapel wajib diisi.')
    .max(5, 'Nama singkat maksimal 5 karakter.'),
  nama: z.string().trim().min(2, 'Nama mata pelajaran wajib diisi.'),
  induk: z.string().trim().optional().default(''),
  kelompok: z.string().trim().min(1, 'Kelompok wajib dipilih.').default('Umum'),
  jurusan: z.string().trim().optional().default('UMUM'),
  kurikulum: z.string().trim().optional().default('Kurikulum Merdeka'),
  mapelPilihan: z.boolean().optional().default(false),
  jjm: z.coerce.number().int().min(0).max(40).optional().default(0),
  urutan: z.coerce.number().int().min(1).max(999).optional().default(1),
  kkm: z.coerce.number().int().min(0).max(100).optional().default(75),
});

export type LembagaMapelInput = z.input<typeof lembagaMapelSchema>;

export interface LembagaMapelItem {
  id: number;
  kode: string;
  nama: string;
  induk: string;
  kelompok: string;
  jurusan: string;
  kurikulum: string;
  mapelPilihan: boolean;
  jjm: number;
  urutan: number;
  kkm: number;
}

export const KURIKULUM_OPTIONS = ['Kurmer', 'K13'] as const;
export const JENIS_NAMA_KELAS_OPTIONS = ['Huruf', 'Angka'] as const;

export const lembagaKelasSchema = z.object({
  tingkat: z.enum(['VII', 'VIII', 'IX']).default('VII'),
  nama: z.string().trim().min(1, 'Nama kelas wajib diisi.'),
  namaAlias: z.string().trim().optional().default(''),
  waliKelas: z.string().trim().optional().default(''),
  jurusan: z.string().trim().optional().default('UMUM'),
  jenis: z.string().trim().optional().default('Paket'),
  kurikulum: z.string().trim().optional().default('Kurmer'),
  jenisNamaKelas: z.string().trim().optional().default('Huruf'),
  kapasitas: z.coerce.number().int().min(1).max(60).optional().default(32),
});

export type LembagaKelasInput = z.input<typeof lembagaKelasSchema>;

export const lembagaKelasBulkSchema = z.object({
  tingkat: z.enum(['VII', 'VIII', 'IX']),
  kurikulum: z.string().trim().min(1, 'Kurikulum wajib dipilih.'),
  jenisNamaKelas: z.enum(['Huruf', 'Angka']),
  mulaiDari: z.string().trim().min(1, 'Awal penamaan kelas wajib dipilih.'),
  jumlahKelas: z.coerce.number().int().min(1, 'Minimal 1 kelas.').max(15, 'Maksimal 15 kelas sekaligus.'),
});

export type LembagaKelasBulkInput = z.input<typeof lembagaKelasBulkSchema>;

export interface LembagaKelasItem {
  id: number;
  tingkat: 'VII' | 'VIII' | 'IX';
  nama: string;
  namaAlias: string;
  waliKelas: string;
  jurusan: string;
  jenis: string;
  kurikulum: string;
  jenisNamaKelas: string;
  kapasitas: number;
  jumlahSiswa: number;
}

export interface LaporanCetakResponse {
  jurnalRows: JurnalItem[];
  meetings: string[];
  presensiRows: {
    nis: string;
    nama: string;
    jk: 'L' | 'P';
    statuses: string[];
    s: number;
    i: number;
    a: number;
  }[];
}

export const NILAI_KATEGORI_OPTIONS = [
  'Sumatif Lingkup Materi',
  'Sumatif Tengah Semester (STS)',
  'Sumatif Akhir Semester (SAS)',
  'Formatif / Tugas Harian',
  'Praktik / Keterampilan',
  'Proyek P5RA',
] as const;

export const siswaPindahKelasSchema = z.object({
  siswaId: z.coerce.number().int().min(1, 'Siswa wajib dipilih.'),
  kelasTujuan: z.string().trim().min(1, 'Kelas tujuan wajib dipilih.'),
  tahunPelajaran: z.string().trim().optional().default(''),
  keterangan: z.string().trim().optional().default(''),
});

export type SiswaPindahKelasInput = z.input<typeof siswaPindahKelasSchema>;

export const siswaNaikKelasSchema = z.object({
  siswaIds: z.array(z.coerce.number().int().min(1)).min(1, 'Pilih minimal 1 siswa.'),
  mode: z.enum(['naik_kelas', 'lulus']),
  kelasTujuan: z.string().trim().optional().default(''),
  tahunPelajaran: z.string().trim().optional().default(''),
  keterangan: z.string().trim().optional().default(''),
});

export type SiswaNaikKelasInput = z.input<typeof siswaNaikKelasSchema>;

export interface SiswaRiwayatItem {
  id: number;
  siswaId: number | null;
  nis: string;
  namaSiswa: string;
  jenis: 'pindah_kelas' | 'naik_kelas' | 'lulus' | 'mutasi' | 'aktif_kembali' | string;
  kelasAsal: string;
  kelasTujuan: string;
  tahunPelajaran: string;
  keterangan: string;
  actorNama: string;
  createdAt: string;
}

export const nilaiStudentRowSchema = z.object({
  siswaId: z.number().int().nullable().optional(),
  nis: z.string().trim().optional().default('-'),
  namaSiswa: z.string().trim().min(1),
  nilai: z.coerce.number().int().min(0, 'Nilai minimal 0.').max(100, 'Nilai maksimal 100.'),
  remedial: z.coerce.number().int().min(0).max(100).nullable().optional(),
  pengayaan: z.string().trim().optional().default(''),
  catatan: z.string().trim().optional().default(''),
});

export const nilaiSaveSchema = z.object({
  tahunPelajaran: z.string().trim().min(1, 'Tahun pelajaran wajib dipilih.'),
  semester: z.enum(['Ganjil', 'Genap']),
  mapel: z.string().trim().optional().default(''),
  kelas: z.string().trim().min(1, 'Kelas wajib dipilih.'),
  judul: z.string().trim().min(2, 'Judul penilaian minimal 2 karakter.'),
  kategori: z.string().trim().min(1, 'Kategori penilaian wajib dipilih.'),
  kkm: z.coerce.number().int().min(0).max(100),
  tanggal: z.string().trim().optional().default(''),
  keterangan: z.string().trim().optional().default(''),
  items: z.array(nilaiStudentRowSchema).optional(),
});

export type NilaiSaveInput = z.input<typeof nilaiSaveSchema>;

export interface NilaiSummaryItem {
  id: number;
  namaGuru: string;
  tahunPelajaran: string;
  semester: 'Ganjil' | 'Genap' | string;
  mapel: string;
  kelas: string;
  judul: string;
  kategori: string;
  kkm: number;
  tanggal: string;
  keterangan: string;
  totalSiswa: number;
  tuntasCount: number;
  belumTuntasCount: number;
  remedialCount: number;
  pengayaanCount: number;
  rataRata: number;
  nilaiTertinggi: number;
  nilaiTerendah: number;
  createdAt: string;
  updatedAt: string;
}

export interface NilaiStudentRow {
  siswaId: number | null;
  nis: string;
  namaSiswa: string;
  jk: 'L' | 'P';
  nilai: number;
  remedial: number | null;
  nilaiAkhir: number;
  tuntasAwal: boolean;
  tuntas: boolean;
  pengayaan: string;
  catatan: string;
}

export interface NilaiDetailResponse {
  ok: boolean;
  assessment: {
    id: number;
    namaGuru: string;
    tahunPelajaran: string;
    semester: 'Ganjil' | 'Genap' | string;
    mapel: string;
    kelas: string;
    judul: string;
    kategori: string;
    kkm: number;
    tanggal: string;
    keterangan: string;
  };
  items: NilaiStudentRow[];
}

export interface NilaiRekapResponse {
  ok: boolean;
  kelas: string;
  assessments: {
    id: number;
    judul: string;
    kategori: string;
    mapel: string;
    kkm: number;
    semester: string;
    tahunPelajaran: string;
  }[];
  students: {
    siswaId: number | null;
    nis: string;
    namaSiswa: string;
    jk: 'L' | 'P';
    scores: Record<
      string,
      {
        nilai: number;
        remedial: number | null;
        nilaiAkhir: number;
        tuntas: boolean;
      } | null
    >;
    jumlahDinilai: number;
    jumlahTuntas: number;
    rataRata: number;
  }[];
}

export const WALI_KELAS_KATEGORI_OPTIONS = [
  'Akademik',
  'Kehadiran',
  'Sosial & Emosional',
  'Prestasi',
  'Bimbingan Khusus',
] as const;

export type WaliKelasKategori = (typeof WALI_KELAS_KATEGORI_OPTIONS)[number];

export const waliKelasCatatanSchema = z.object({
  kelas: z.string().trim().min(1, 'Kelas wajib dipilih.'),
  tanggal: z.string().trim().min(1, 'Tanggal wajib diisi.'),
  siswaId: z.number().int().min(1).nullable().optional().default(null),
  kategori: z.string().trim().min(1, 'Kategori bimbingan wajib dipilih.'),
  catatan: z
    .string()
    .trim()
    .min(2, 'Catatan bimbingan minimal 2 karakter.')
    .max(5000, 'Catatan bimbingan maksimal 5000 karakter.'),
  tindakLanjut: z.string().trim().max(255, 'Tindak lanjut maksimal 255 karakter.').optional().default(''),
});

export type WaliKelasCatatanInput = z.input<typeof waliKelasCatatanSchema>;

export interface WaliKelasKelasItem {
  id: number;
  tingkat: string;
  nama: string;
  namaAlias: string;
  waliKelas: string;
  jumlahSiswa: number;
}

export interface WaliKelasCatatanItem {
  id: number;
  userId: number;
  namaGuru: string;
  kelas: string;
  siswaId: number | null;
  nis: string;
  namaSiswa: string;
  tanggal: string;
  kategori: string;
  catatan: string;
  tindakLanjut: string;
  createdAt: string;
  updatedAt: string;
}

export interface WaliKelasSiswaRekap {
  id: number;
  nis: string;
  nisn: string;
  nama: string;
  jk: 'L' | 'P';
  presensi: {
    hadir: number;
    sakit: number;
    izin: number;
    alpa: number;
    total: number;
    persenHadir: number;
  };
  nilai: {
    jumlahPenilaian: number;
    jumlahDinilai: number;
    jumlahTuntas: number;
    jumlahBelumTuntas: number;
    jumlahRemedial: number;
    jumlahPengayaan: number;
    rataRata: number;
  };
  jumlahCatatan: number;
}

export interface WaliKelasMeetingItem {
  id: number;
  tanggal: string;
  mapel: string;
  namaGuru: string;
  jamKe: string;
  total: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  keterangan: string;
}

export interface WaliKelasAssesmentItem {
  id: number;
  namaGuru: string;
  mapel: string;
  judul: string;
  kategori: string;
  kkm: number;
  tanggal: string;
  semester: string;
  tahunPelajaran: string;
  keterangan: string;
  totalSiswa: number;
  tuntasCount: number;
  belumTuntasCount: number;
  remedialCount: number;
  pengayaanCount: number;
  rataRata: number;
  nilaiTertinggi: number;
  nilaiTerendah: number;
  items: {
    siswaId: number | null;
    nis: string;
    namaSiswa: string;
    nilai: number;
    remedial: number | null;
    nilaiAkhir: number;
    tuntasAwal: boolean;
    tuntas: boolean;
    pengayaan: string;
    catatan: string;
  }[];
}

export interface WaliKelasPerMapelItem {
  mapel: string;
  guru: string[];
  jumlahPenilaian: number;
  jumlahDinilai: number;
  tuntasCount: number;
  belumTuntasCount: number;
  remedialCount: number;
  pengayaanCount: number;
  rataRata: number;
}

export interface WaliKelasRekapResponse {
  ok: boolean;
  kelas: {
    id: number;
    tingkat: string;
    nama: string;
    namaAlias: string;
    waliKelas: string;
    jumlahSiswa: number;
  };
  tahunPelajaran: string;
  semester: string;
  siswa: WaliKelasSiswaRekap[];
  meetings: WaliKelasMeetingItem[];
  assessments: WaliKelasAssesmentItem[];
  perMapel: WaliKelasPerMapelItem[];
  catatan: WaliKelasCatatanItem[];
  ringkasan: {
    totalSiswa: number;
    totalPertemuan: number;
    hadir: number;
    sakit: number;
    izin: number;
    alpa: number;
    persenHadir: number;
    totalPenilaian: number;
    totalMapel: number;
    siswaPerluPerhatian: number;
    totalRemedial: number;
    totalPengayaan: number;
    totalCatatan: number;
  };
}