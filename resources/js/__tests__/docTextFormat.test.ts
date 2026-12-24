import { describe, expect, it } from 'vitest';
import {
  enhanceDocReadView,
  hasDocContent,
  normalizeDocHtml,
  stripFormattingKeepStructure,
  tidyDocContent,
  toDocHtml,
} from '../lib/docTextFormat';

describe('docTextFormat', () => {
  it('mengonversi teks polos lama dengan paragraf, poin, dan nomor menjadi HTML rapi', () => {
    const raw = [
      'Peserta didik memahami nilai < 75 perlu bimbingan.',
      '',
      '- Membaca ayat dengan tartil',
      '- Menjelaskan isi kandungan',
      '',
      '1. Guru memberi salam',
      '2. Guru mengajak berdoa',
    ].join('\n');

    const html = toDocHtml(raw);
    expect(html).toContain('<p>Peserta didik memahami nilai &lt; 75 perlu bimbingan.</p>');
    expect(html).toContain('<ul><li>Membaca ayat dengan tartil</li><li>Menjelaskan isi kandungan</li></ul>');
    expect(html).toContain('<ol><li>Guru memberi salam</li><li>Guru mengajak berdoa</li></ol>');
  });

  it('merapikan spasi, tanda baca, kapitalisasi, daftar, dan potongan baris PDF', () => {
    const messy = [
      '  peserta didik   mampu membaca ,menulis ,dan memahami materi pada pukul 07:30 bersama S.Ag. dan M.Pd.  ',
      'kegiatan pembelajaran dilakukan secara berkelompok untuk melatih kemampuan',
      'berpikir kritis dan kolaborasi antar teman sekelas.',
      '',
      '•   menyiapkan buku paket',
      '- membaca   basmalah',
      '',
      '1. guru membuka   pelajaran',
      '2) peserta didik   menyimak',
    ].join('\n');

    const tidy = tidyDocContent(messy);
    expect(tidy).toContain(
      '<p>Peserta didik mampu membaca, menulis, dan memahami materi pada pukul 07:30 bersama S.Ag. dan M.Pd.</p>',
    );
    expect(tidy).toContain(
      '<p>Kegiatan pembelajaran dilakukan secara berkelompok untuk melatih kemampuan berpikir kritis dan kolaborasi antar teman sekelas.</p>',
    );
    expect(tidy).toContain('<ul><li>Menyiapkan buku paket</li><li>Membaca basmalah</li></ul>');
    expect(tidy).toContain('<ol><li>Guru membuka pelajaran</li><li>Peserta didik menyimak</li></ol>');
  });

  it('mempertahankan format tebal/miring/rata dan teks Arab saat dirapikan', () => {
    const formatted =
      '<p class="doc-align-justify"><strong>materi pokok :</strong> إِنَّا أَنْزَلْنَاهُ   fii lailatil qadr.</p>';
    const tidy = tidyDocContent(formatted);

    expect(tidy).toContain('class="doc-align-justify"');
    expect(tidy).toContain('<strong>Materi pokok:</strong>');
    expect(tidy).toContain('إِنَّا أَنْزَلْنَاهُ');
  });

  it('menghapus XSS dan membersihkan HTML tempelan Word menjadi tag & kelas aman', () => {
    const dirty =
      '<p style="text-align: center; mso-line-height-rule: exactly;" onclick="alert(1)"><span style="font-weight: bold">Judul</span><script>evil()</script></p><iframe src="https://evil.test"></iframe>';

    const clean = normalizeDocHtml(dirty);
    expect(clean).toBe('<p class="doc-align-center"><strong>Judul</strong></p>');
    expect(clean).not.toContain('script');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('iframe');
    expect(clean).not.toContain('style=');
  });

  it('membersihkan format inline namun mempertahankan struktur daftar dan paragraf', () => {
    const html =
      '<p class="doc-align-right"><strong>Judul</strong> <em>penting</em></p><ul><li><u>Poin satu</u></li></ul>';
    expect(stripFormattingKeepStructure(html)).toBe('<p>Judul penting</p><ul><li>Poin satu</li></ul>');
  });

  it('mendeteksi kolom kosong pada HTML kosong seperti <p><br></p>', () => {
    expect(hasDocContent('')).toBe(false);
    expect(hasDocContent('<p><br></p>')).toBe(false);
    expect(hasDocContent('<p>&nbsp;   </p>')).toBe(false);
    expect(hasDocContent('<p>Isi modul</p>')).toBe(true);
  });

  it('menautkan path dokumen PDF lokal dan menandai sub-judul pertemuan di tampilan baca', () => {
    const container = document.createElement('div');
    container.innerHTML = toDocHtml(
      'PERTEMUAN 1 (2 JP : 80 MENIT)\nRujukan utama: Buku Teks (/api/uploads/dokumen/buku-alquran-hadis-kelas-7.pdf).',
    );

    enhanceDocReadView(container);

    const sub = container.querySelector('.doc-subheading');
    expect(sub?.textContent).toBe('PERTEMUAN 1 (2 JP : 80 MENIT)');

    const link = container.querySelector('a.doc-inline-link') as HTMLAnchorElement | null;
    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toBe('/api/uploads/dokumen/buku-alquran-hadis-kelas-7.pdf');
    expect(link?.textContent).toBe('/api/uploads/dokumen/buku-alquran-hadis-kelas-7.pdf');
    expect(container.textContent).toContain(').');
  });
});
