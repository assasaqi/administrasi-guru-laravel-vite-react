import { describe, expect, it } from 'vitest';
import { buildCsv } from '../lib/csv';
import {
  parseCsvRows,
  parseGuruCsv,
  parseSiswaCsv,
  TEMPLATE_GURU_HEADERS,
  TEMPLATE_SISWA_HEADERS,
} from '../lib/csvImport';

describe('template upload CSV', () => {
  it('contains only the header row, so no contoh data can be imported', () => {
    const guru = buildCsv([...TEMPLATE_GURU_HEADERS], []);
    const siswa = buildCsv([...TEMPLATE_SISWA_HEADERS], []);
    expect(parseGuruCsv(guru)).toEqual([]);
    expect(parseSiswaCsv(siswa)).toEqual([]);
  });

  it('reads Indonesian Excel export with semicolons and commas inside quoted cells', () => {
    const csv = [
      '"Kelas";"NIS";"NISN";"Nama";"JK (L/P)";"Tempat Lahir";"Tanggal Lahir";"Status"',
      '"VII-A";"260001";"3134507211";"Siti, Aminah";"P";"Mataram, NTB";"15/03/2014";"Aktif"',
    ].join('\r\n');
    expect(parseSiswaCsv(csv)).toEqual([
      {
        kelas: 'VII-A',
        nis: '260001',
        nisn: '3134507211',
        nama: 'Siti, Aminah',
        jk: 'P',
        tempatLahir: 'Mataram, NTB',
        tanggalLahir: '2014-03-15',
        status: 'Aktif',
      },
    ]);
  });

  it('maps columns by header name even when reordered', () => {
    const csv = [
      'Nama,NUPTK/NIK,Tanggal Lahir,JK,Wali Kelas',
      '"Budi Santoso","4563751653200313","10-05-1985","L","IX-A"',
    ].join('\n');
    expect(parseGuruCsv(csv)).toEqual([
      expect.objectContaining({
        nuptkNik: '4563751653200313',
        nama: 'Budi Santoso',
        jk: 'L',
        tanggalLahir: '1985-05-10',
        waliKelas: 'IX-A',
        mapel: '-',
        jabatan: 'Guru Mata Pelajaran',
      }),
    ]);
  });

  it('does not skip the first data row of a headerless file', () => {
    const rows = parseSiswaCsv('VII-B,260002,,Nisa Putri,L,Mataram,2014-07-02,Aktif');
    expect(rows).toHaveLength(1);
    expect(rows[0].nama).toBe('Nisa Putri');
  });

  it('restores IDs saved by Excel in scientific notation', () => {
    const rows = parseGuruCsv([
      'NUPTK/NIK,Nama',
      '4.563751653200313E+15,Budi',
    ].join('\n'));
    expect(rows[0].nuptkNik).toBe('4563751653200313');
  });

  it('handles escaped quotes and BOM', () => {
    expect(parseCsvRows('\ufeff"Nama","Catatan"\r\n"Doe, ""John""","Oke"')).toEqual([
      ['Nama', 'Catatan'],
      ['Doe, "John"', 'Oke'],
    ]);
  });
});
