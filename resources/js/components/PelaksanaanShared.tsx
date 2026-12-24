import type { BahanAjarItem, LembagaProfil, LkpdItem, UserSession } from '@madrasah/shared';
import { hasDocContent } from '../lib/docTextFormat';
import { RichDocContent } from './DocRichEditor';
import { PrintKop, PrintSignature } from './PerangkatShared';

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function formatLetter(index: number): string {
  return `${ALPHA[index] ?? String(index + 1)}.`;
}

/**
 * Baris identitas dokumen (label : nilai) dengan tanda titik dua sejajar rapi
 * sesuai kaidah tata naskah resmi Indonesia.
 */
export function DocIdentity({ rows }: { rows: Array<{ label: string; value: string }> }) {
  return (
    <div className="doc-identity doc-identity-box">
      <div className="doc-identity-grid">
        {rows.map((row) => (
          <div key={row.label} className="doc-identity-row">
            <span className="doc-identity-label">{row.label}</span>
            <span className="doc-identity-colon">:</span>
            <span className="doc-identity-value">{row.value || '-'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Tabel identitas satu kolom dengan titik dua sejajar untuk dokumen naratif (Bahan Ajar, LKPD, Penilaian). */
export function FormalIdentityTable({
  rows,
}: {
  rows: Array<{ label: string; value: string }>;
}) {
  return (
    <table className="modul-identity-table">
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <td className="modul-id-label">{row.label}</td>
            <td className="modul-id-colon">:</td>
            <td className="modul-id-value">{row.value || '-'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function docPeriod(profil?: LembagaProfil, tahun?: string, semester?: string): string {
  const th = tahun || profil?.tahunPelajaranAktif || '-';
  const sm = semester || profil?.semesterAktif || '-';
  return `${th} / Semester ${sm}`;
}

interface FormalSectionEntry {
  title: string;
  body: string;
  hangingIndent?: boolean;
  plain?: boolean;
}

/**
 * Daftar bagian bernomor huruf kapital (B., C., D., ...) yang otomatis melompati bagian
 * kosong tanpa menyisakan huruf terlewat.
 */
function FormalLetterSections({
  startIndex,
  sections,
}: {
  startIndex: number;
  sections: FormalSectionEntry[];
}) {
  const filled = sections.filter((section) => hasDocContent(section.body));
  return (
    <>
      {filled.map((section, idx) => (
        <div key={section.title} className="modul-print-entry">
          <h4 className="modul-print-sub-title">
            <span className="modul-print-letter">{formatLetter(startIndex + idx)}</span>
            <span>{section.title}</span>
          </h4>
          <div className="modul-print-entry-body">
            {section.plain ? (
              <p className="modul-print-plain">{section.body}</p>
            ) : section.hangingIndent ? (
              <div className="modul-print-pustaka">
                <RichDocContent value={section.body} />
              </div>
            ) : (
              <RichDocContent value={section.body} />
            )}
          </div>
        </div>
      ))}
    </>
  );
}

export function BahanAjarDocument({
  item,
  profil,
  user,
}: {
  item: BahanAjarItem;
  profil?: LembagaProfil;
  user: UserSession;
}) {
  const identityRows = [
    { label: 'Satuan Pendidikan', value: profil?.namaMadrasah || '-' },
    { label: 'Mata Pelajaran', value: item.mapel || '-' },
    { label: 'Kelas / Rombel', value: item.kelas || '-' },
    { label: 'Jenis Bahan Ajar', value: item.jenis || '-' },
    { label: 'Judul / Topik', value: item.judul || '-' },
    ...(hasDocContent(item.data?.alokasi)
      ? [{ label: 'Alokasi Waktu', value: item.data?.alokasi || '-' }]
      : []),
    { label: 'Tahun Pelajaran', value: docPeriod(profil, item.tahunPelajaran, item.semester) },
    { label: 'Guru Mata Pelajaran', value: user.nama || '-' },
  ];

  const sections: FormalSectionEntry[] = [
    { title: 'Tujuan Pembelajaran', body: item.data?.tujuan || '' },
    { title: 'Uraian Materi', body: item.data?.uraian || '' },
    { title: 'Rangkuman', body: item.data?.rangkuman || '' },
    { title: 'Sumber Belajar / Referensi', body: item.data?.sumber || '', hangingIndent: true },
    { title: 'Keterangan', body: item.keterangan || '' },
    ...(item.tautan ? [{ title: 'Tautan Pendukung', body: item.tautan, plain: true }] : []),
  ];

  return (
    <article className="print-only modul-print-doc formal-print-doc text-black">
      <PrintKop
        profil={profil}
        title="BAHAN AJAR / MATERI PEMBELAJARAN"
        subtitle={`${(item.mapel || 'MATA PELAJARAN').toUpperCase()} — KELAS ${item.kelas || '-'}`}
      />

      <div className="modul-print-body">
        <div className="modul-print-entries">
          <div className="modul-print-entry modul-print-identity">
            <h4 className="modul-print-sub-title">
              <span className="modul-print-letter">A.</span>
              <span>Identitas Bahan Ajar</span>
            </h4>
            <div className="modul-print-entry-body">
              <FormalIdentityTable rows={identityRows} />
            </div>
          </div>

          <FormalLetterSections startIndex={1} sections={sections} />
        </div>
      </div>

      <PrintSignature profil={profil} user={user} />
    </article>
  );
}

export function LkpdDocument({
  item,
  profil,
  user,
}: {
  item: LkpdItem;
  profil?: LembagaProfil;
  user: UserSession;
}) {
  const identityRows = [
    { label: 'Satuan Pendidikan', value: profil?.namaMadrasah || '-' },
    { label: 'Mata Pelajaran', value: item.mapel || '-' },
    { label: 'Kelas / Rombel', value: item.kelas || '-' },
    { label: 'Jenis LKPD', value: item.jenis || '-' },
    { label: 'Judul / Topik', value: item.judul || '-' },
    ...(hasDocContent(item.data?.alokasi)
      ? [{ label: 'Alokasi Waktu', value: item.data?.alokasi || '-' }]
      : []),
    { label: 'Tahun Pelajaran', value: docPeriod(profil, item.tahunPelajaran, item.semester) },
    { label: 'Guru Mata Pelajaran', value: user.nama || '-' },
  ];

  const sections: FormalSectionEntry[] = [
    { title: 'Tujuan Pembelajaran', body: item.data?.tujuan || '' },
    { title: 'Petunjuk Pengerjaan', body: item.deskripsi || '' },
    { title: 'Alat dan Bahan', body: item.data?.alatBahan || '' },
    { title: 'Langkah Kerja', body: item.data?.langkahKerja || '' },
    { title: 'Pertanyaan / Tugas', body: item.data?.pertanyaan || '' },
    { title: 'Kesimpulan', body: item.data?.kesimpulan || '' },
    ...(item.tautan ? [{ title: 'Tautan Pendukung', body: item.tautan, plain: true }] : []),
  ];

  return (
    <article className="print-only modul-print-doc formal-print-doc text-black">
      <PrintKop
        profil={profil}
        title="LEMBAR KERJA PESERTA DIDIK (LKPD)"
        subtitle={`${(item.mapel || 'MATA PELAJARAN').toUpperCase()} — KELAS ${item.kelas || '-'}`}
      />

      <div className="modul-print-body">
        <div className="lkpd-student-box">
          <div className="lkpd-student-grid">
            <div className="lkpd-student-row">
              <span>Nama Peserta Didik / Kelompok</span>
              <span>:</span>
              <span className="lkpd-fill-line" />
            </div>
            <div className="lkpd-student-row">
              <span>Kelas / Hari, Tanggal</span>
              <span>:</span>
              <span className="lkpd-fill-line" />
            </div>
          </div>
        </div>

        <div className="modul-print-entries">
          <div className="modul-print-entry modul-print-identity">
            <h4 className="modul-print-sub-title">
              <span className="modul-print-letter">A.</span>
              <span>Identitas LKPD</span>
            </h4>
            <div className="modul-print-entry-body">
              <FormalIdentityTable rows={identityRows} />
            </div>
          </div>

          <FormalLetterSections startIndex={1} sections={sections} />
        </div>
      </div>

      <PrintSignature profil={profil} user={user} />
    </article>
  );
}

export function BahanAjarListDocument({
  items,
  profil,
  user,
  tahun,
  semester,
}: {
  items: BahanAjarItem[];
  profil?: LembagaProfil;
  user: UserSession;
  tahun: string;
  semester: string;
}) {
  return (
    <article className="print-only modul-print-doc formal-print-doc text-black">
      <PrintKop
        profil={profil}
        title="DAFTAR BAHAN AJAR / MATERI PEMBELAJARAN"
        subtitle={`${tahun} — Semester ${semester}`}
      />
      <DocIdentity
        rows={[
          { label: 'Satuan Pendidikan', value: profil?.namaMadrasah || '-' },
          { label: 'Nama Guru', value: user.nama || '-' },
          { label: 'Mata Pelajaran', value: user.mapel && user.mapel !== '-' ? user.mapel : '-' },
          { label: 'Tahun / Semester', value: `${tahun} — Semester ${semester}` },
          { label: 'Jumlah Dokumen', value: `${items.length} bahan ajar` },
        ]}
      />
      <table className="mt-4 w-full border-collapse text-[9px]">
        <colgroup className="print-colgroup">
          {['4%', '30%', '16%', '8%', '14%', '28%'].map((width, index) => (
            <col key={index} style={{ width }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {['No', 'Judul / Materi', 'Jenis', 'Kelas', 'Alokasi', 'Keterangan'].map((head) => (
              <th key={head} className="font-normal text-[13px]">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={6} className="border border-black px-2 py-3 text-center">
                Belum ada bahan ajar.
              </td>
            </tr>
          ) : (
            items.map((item, idx) => (
              <tr key={item.id}>
                <td className="border border-black px-1 py-1 text-center">{idx + 1}</td>
                <td className="border border-black px-1 py-1">{item.judul || '-'}</td>
                <td className="border border-black px-1 py-1">{item.jenis || '-'}</td>
                <td className="border border-black px-1 py-1 text-center">{item.kelas || '-'}</td>
                <td className="border border-black px-1 py-1">{item.data?.alokasi || '-'}</td>
                <td className="border border-black px-1 py-1">{item.keterangan || '-'}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <PrintSignature profil={profil} user={user} />
    </article>
  );
}

export function LkpdListDocument({
  items,
  profil,
  user,
  tahun,
  semester,
}: {
  items: LkpdItem[];
  profil?: LembagaProfil;
  user: UserSession;
  tahun: string;
  semester: string;
}) {
  return (
    <article className="print-only modul-print-doc formal-print-doc text-black">
      <PrintKop
        profil={profil}
        title="DAFTAR LEMBAR KERJA PESERTA DIDIK (LKPD)"
        subtitle={`${tahun} — Semester ${semester}`}
      />
      <DocIdentity
        rows={[
          { label: 'Satuan Pendidikan', value: profil?.namaMadrasah || '-' },
          { label: 'Nama Guru', value: user.nama || '-' },
          { label: 'Mata Pelajaran', value: user.mapel && user.mapel !== '-' ? user.mapel : '-' },
          { label: 'Tahun / Semester', value: `${tahun} — Semester ${semester}` },
          { label: 'Jumlah Dokumen', value: `${items.length} LKPD` },
        ]}
      />
      <table className="mt-4 w-full border-collapse text-[9px]">
        <colgroup className="print-colgroup">
          {['4%', '32%', '16%', '8%', '14%', '26%'].map((width, index) => (
            <col key={index} style={{ width }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {['No', 'Judul LKPD', 'Jenis', 'Kelas', 'Alokasi', 'Deskripsi Singkat'].map((head) => (
              <th key={head} className="font-normal text-[13px]">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={6} className="border border-black px-2 py-3 text-center">
                Belum ada LKPD.
              </td>
            </tr>
          ) : (
            items.map((item, idx) => (
              <tr key={item.id}>
                <td className="border border-black px-1 py-1 text-center">{idx + 1}</td>
                <td className="border border-black px-1 py-1">{item.judul || '-'}</td>
                <td className="border border-black px-1 py-1">{item.jenis || '-'}</td>
                <td className="border border-black px-1 py-1 text-center">{item.kelas || '-'}</td>
                <td className="border border-black px-1 py-1">{item.data?.alokasi || '-'}</td>
                <td className="border border-black px-1 py-1">{item.deskripsi || '-'}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <PrintSignature profil={profil} user={user} />
    </article>
  );
}
