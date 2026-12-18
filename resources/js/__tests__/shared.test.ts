import { safeHttpUrl, nilaiSaveSchema, siswaNaikKelasSchema } from '@madrasah/shared';
import { describe, expect, it } from 'vitest';

describe('URL & schema security', () => {
  it('allows only http(s) URLs and safe /api/uploads/ paths', () => {
    expect(safeHttpUrl('https://drive.google.com/file/1')).toBe('https://drive.google.com/file/1');
    expect(safeHttpUrl('http://madrasah.sch.id/doc.pdf')).toBe('http://madrasah.sch.id/doc.pdf');
    expect(safeHttpUrl('/api/uploads/dokumen/abc-123.pdf')).toBe('/api/uploads/dokumen/abc-123.pdf');

    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeHttpUrl('//evil.example/payload')).toBeNull();
    expect(safeHttpUrl('')).toBeNull();
  });

  it('validates nilaiSaveSchema range constraints', () => {
    const valid = nilaiSaveSchema.safeParse({
      tahunPelajaran: '2026/2027',
      semester: 'Ganjil',
      kelas: 'VII-A',
      judul: 'Sumatif 1',
      kategori: 'Formatif',
      kkm: 75,
      items: [{ namaSiswa: 'Andi', nilai: 88, remedial: null }],
    });
    expect(valid.success).toBe(true);

    const invalid = nilaiSaveSchema.safeParse({
      tahunPelajaran: '2026/2027',
      semester: 'Ganjil',
      kelas: 'VII-A',
      judul: 'Sumatif 1',
      kategori: 'Formatif',
      kkm: 120,
    });
    expect(invalid.success).toBe(false);
  });

  it('requires at least one student for bulk promotion', () => {
    expect(siswaNaikKelasSchema.safeParse({ siswaIds: [], mode: 'lulus' }).success).toBe(false);
    expect(siswaNaikKelasSchema.safeParse({ siswaIds: [1, 2], mode: 'lulus' }).success).toBe(true);
  });
});
