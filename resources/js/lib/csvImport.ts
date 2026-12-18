/**
 * Parser & kop template untuk upload CSV Guru / Siswa.
 *
 * Template diunduh tanpa baris contoh agar data palsu tidak terimpor saat
 * pengguna lupa menghapusnya. Parser menerima file hasil Excel (koma,
 * titik koma, atau tab; berkutip ganda), mengenali kop berdasarkan nama
 * kolom, dan merapikan format tanggal/ID yang sering berubah di spreadsheet.
 */

import type { DaftarGuruInput, SiswaInput } from './shared';

export const TEMPLATE_GURU_HEADERS = [
  'NUPTK/NIK',
  'NIP',
  'Nama',
  'JK (L/P)',
  'Pendidikan',
  'Tempat Lahir',
  'Tanggal Lahir',
  'Wali Kelas',
  'Password',
] as const;

export const TEMPLATE_SISWA_HEADERS = [
  'Kelas',
  'NIS',
  'NISN',
  'Nama',
  'JK (L/P)',
  'Tempat Lahir',
  'Tanggal Lahir',
  'Status',
] as const;

type GuruField = keyof DaftarGuruInput;
type SiswaField = keyof SiswaInput;

const GURU_ALIASES: Record<string, GuruField> = {
  nuptknik: 'nuptkNik',
  nuptk: 'nuptkNik',
  nik: 'nuptkNik',
  nip: 'nip',
  nama: 'nama',
  namaguru: 'nama',
  jk: 'jk',
  jklp: 'jk',
  jeniskelamin: 'jk',
  pendidikan: 'pendidikan',
  pendidikanterakhir: 'pendidikan',
  tempatlahir: 'tempatLahir',
  ttl: 'tempatLahir',
  tanggallahir: 'tanggalLahir',
  tgllahir: 'tanggalLahir',
  tgl: 'tanggalLahir',
  walikelas: 'waliKelas',
  wali: 'waliKelas',
  password: 'password',
  sandi: 'password',
  mapel: 'mapel',
  matapelajaran: 'mapel',
  jabatan: 'jabatan',
  status: 'status',
};

const SISWA_ALIASES: Record<string, SiswaField> = {
  kelas: 'kelas',
  nis: 'nis',
  nisn: 'nisn',
  nama: 'nama',
  namasiswa: 'nama',
  jk: 'jk',
  jklp: 'jk',
  jeniskelamin: 'jk',
  tempatlahir: 'tempatLahir',
  ttl: 'tempatLahir',
  tanggallahir: 'tanggalLahir',
  tgllahir: 'tanggalLahir',
  status: 'status',
};

const GURU_POSITION: GuruField[] = [
  'nuptkNik',
  'nip',
  'nama',
  'jk',
  'pendidikan',
  'tempatLahir',
  'tanggalLahir',
  'waliKelas',
  'password',
];

const SISWA_POSITION: SiswaField[] = [
  'kelas',
  'nis',
  'nisn',
  'nama',
  'jk',
  'tempatLahir',
  'tanggalLahir',
  'status',
];

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const candidates = [';', ',', '\t'];
  let best = ',';
  let bestCount = -1;
  for (const candidate of candidates) {
    const count = firstLine.split(candidate).length - 1;
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return bestCount > 0 ? best : ',';
}

/** CSV dengan dukungan kutip ganda (""), BOM, CRLF, dan koma di dalam sel. */
export function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(clean);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];
    if (inQuotes) {
      if (char === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"' && cell.trim() === '') {
      inQuotes = true;
      continue;
    }
    if (char === delimiter) {
      row.push(cell.trim());
      cell = '';
      continue;
    }
    if (char === '\r') continue;
    if (char === '\n') {
      row.push(cell.trim());
      if (row.some((value) => value !== '')) rows.push(row);
      row = [];
      cell = '';
      continue;
    }
    cell += char;
  }
  row.push(cell.trim());
  if (row.some((value) => value !== '')) rows.push(row);
  return rows;
}

function headerIndexMap<F extends string>(
  row: string[],
  aliases: Record<string, F>,
  position: F[],
): { map: Partial<Record<F, number>>; hasHeader: boolean } {
  const normalized = row.map(normalizeHeader);
  const hits = normalized.filter((value) => aliases[value] !== undefined).length;
  if (hits < 2 || hits < Math.ceil(row.length / 2)) {
    return {
      map: Object.fromEntries(position.map((field, index) => [field, index])) as Partial<Record<F, number>>,
      hasHeader: false,
    };
  }
  const map: Partial<Record<F, number>> = {};
  normalized.forEach((value, index) => {
    const field = aliases[value];
    if (field !== undefined && map[field] === undefined) map[field] = index;
  });
  return { map, hasHeader: true };
}

function cellAt<F extends string>(
  row: string[],
  map: Partial<Record<F, number>>,
  field: F,
): string {
  const index = map[field];
  return index === undefined ? '' : (row[index] ?? '').trim();
}

function normalizeDate(value: string): string {
  const text = value.trim();
  if (!text) return '';
  const pad = (part: string) => part.padStart(2, '0');
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (iso) return `${iso[1]}-${pad(iso[2])}-${pad(iso[3])}`;
  const slashIso = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(text);
  if (slashIso) return `${slashIso[1]}-${pad(slashIso[2])}-${pad(slashIso[3])}`;
  const indo = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
  if (indo) return `${indo[3]}-${pad(indo[2])}-${pad(indo[1])}`;
  return text;
}

/** Mengembalikan ID yang sudah lepas dari notasi ilmiah Excel (mis. 4.56375E+15). */
function normalizeId(value: string): string {
  const text = value.trim();
  if (/^\d+(?:\.\d+)?[eE]\+\d+$/.test(text)) {
    const number = Number(text);
    if (Number.isFinite(number)) return number.toFixed(0);
  }
  return text.replace(/\.0+$/, '');
}

function normalizeJk(value: string): 'L' | 'P' | '' {
  const text = value.trim().toUpperCase();
  if (text === 'P' || text.startsWith('PEREMPUAN') || text === 'F' || text === 'PR') return 'P';
  if (text === 'L' || text.startsWith('LAKI') || text === 'M' || text === 'LK') return 'L';
  return '';
}

export function parseGuruCsv(text: string): DaftarGuruInput[] {
  const rows = parseCsvRows(text);
  if (rows.length === 0) return [];
  const { map, hasHeader } = headerIndexMap(rows[0], GURU_ALIASES, GURU_POSITION);
  return rows
    .slice(hasHeader ? 1 : 0)
    .map((row) => {
      const rawStatus = cellAt(row, map, 'status').toLowerCase();
      return {
        nuptkNik: normalizeId(cellAt(row, map, 'nuptkNik')),
        nip: cellAt(row, map, 'nip'),
        nama: cellAt(row, map, 'nama'),
        jk: normalizeJk(cellAt(row, map, 'jk')),
        pendidikan: cellAt(row, map, 'pendidikan'),
        tempatLahir: cellAt(row, map, 'tempatLahir'),
        tanggalLahir: normalizeDate(cellAt(row, map, 'tanggalLahir')),
        waliKelas: cellAt(row, map, 'waliKelas'),
        password: cellAt(row, map, 'password'),
        mapel: cellAt(row, map, 'mapel') || '-',
        jabatan: cellAt(row, map, 'jabatan') || 'Guru Mata Pelajaran',
        ...(rawStatus === 'aktif' || rawStatus === 'nonaktif'
          ? { status: (rawStatus === 'aktif' ? 'Aktif' : 'Nonaktif') as 'Aktif' | 'Nonaktif' }
          : {}),
      };
    })
    .filter((row) => row.nuptkNik && row.nama);
}

export function parseSiswaCsv(text: string): SiswaInput[] {
  const rows = parseCsvRows(text);
  if (rows.length === 0) return [];
  const { map, hasHeader } = headerIndexMap(rows[0], SISWA_ALIASES, SISWA_POSITION);
  return rows
    .slice(hasHeader ? 1 : 0)
    .map((row) => {
      const rawStatus = cellAt(row, map, 'status').toLowerCase();
      const jk = normalizeJk(cellAt(row, map, 'jk'));
      return {
        kelas: cellAt(row, map, 'kelas'),
        nis: normalizeId(cellAt(row, map, 'nis')) || '-',
        nisn: normalizeId(cellAt(row, map, 'nisn')),
        nama: cellAt(row, map, 'nama'),
        jk: jk === 'P' ? ('P' as const) : ('L' as const),
        tempatLahir: cellAt(row, map, 'tempatLahir'),
        tanggalLahir: normalizeDate(cellAt(row, map, 'tanggalLahir')),
        status: (rawStatus === 'mutasi' ? 'Mutasi' : rawStatus === 'alumni' ? 'Alumni' : 'Aktif') as
          | 'Aktif'
          | 'Mutasi'
          | 'Alumni',
      };
    })
    .filter((row) => row.kelas && row.nama);
}
