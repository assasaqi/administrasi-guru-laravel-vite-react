import type { BahanAjarItem, LembagaProfil, LkpdItem, UserSession } from '@madrasah/shared';
import { PrintKop, PrintSignature } from './PerangkatShared';

/** Baris identitas dokumen (label : nilai) untuk bagian atas lembar cetak. */
export function DocIdentity({ rows }: { rows: Array<{ label: string; value: string }> }) {
  return (
    <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 border-y border-black/35 py-2.5 text-[10pt] leading-snug sm:grid-cols-2">
      {rows.map((row) => (
        <div key={row.label} className="flex gap-2">
          <dt className="w-36 shrink-0 font-bold">{row.label}</dt>
          <dd className="min-w-0 flex-1">: {row.value || '-'}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Bagian isi dokumen; bagian kosong tidak ikut dicetak. */
function DocSections({ sections }: { sections: Array<{ title: string; body: string }> }) {
  return (
    <>
      {sections
        .filter((section) => section.body.trim() !== '')
        .map((section) => (
          <section key={section.title} className="mt-4 print-avoid-break">
            <h3 className="text-[10.5pt] font-bold uppercase tracking-wide">{section.title}</h3>
            <p className="mt-1 whitespace-pre-line text-justify text-[10.5pt] leading-[1.55]">
              {section.body}
            </p>
          </section>
        ))}
    </>
  );
}

function docPeriod(profil?: LembagaProfil): string {
  return `${profil?.tahunPelajaranAktif || '-'} — Semester ${profil?.semesterAktif || '-'}`;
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
  return (
    <div className="print-only text-[var(--text)]">
      <PrintKop profil={profil} title="Bahan Ajar / Materi Pembelajaran" subtitle={item.judul} />
      <DocIdentity
        rows={[
          { label: 'Mata Pelajaran', value: item.mapel },
          { label: 'Kelas / Rombel', value: item.kelas },
          { label: 'Jenis Bahan Ajar', value: item.jenis },
          { label: 'Alokasi Waktu', value: item.data?.alokasi || '-' },
          { label: 'Tahun / Semester', value: docPeriod(profil) },
          { label: 'Guru Mata Pelajaran', value: user.nama },
        ]}
      />
      <DocSections
        sections={[
          { title: 'Tujuan Pembelajaran', body: item.data?.tujuan || '' },
          { title: 'Uraian Materi', body: item.data?.uraian || '' },
          { title: 'Rangkuman', body: item.data?.rangkuman || '' },
          { title: 'Sumber Belajar', body: item.data?.sumber || '' },
          { title: 'Keterangan', body: item.keterangan },
        ]}
      />
      {item.tautan ? (
        <p className="mt-4 text-xs">
          <span className="font-semibold">Tautan pendukung: </span>
          {item.tautan}
        </p>
      ) : null}
      <PrintSignature profil={profil} user={user} />
    </div>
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
  return (
    <div className="print-only text-[var(--text)]">
      <PrintKop profil={profil} title="Lembar Kerja Peserta Didik (LKPD)" subtitle={item.judul} />
      <DocIdentity
        rows={[
          { label: 'Mata Pelajaran', value: item.mapel },
          { label: 'Kelas / Rombel', value: item.kelas },
          { label: 'Jenis LKPD', value: item.jenis },
          { label: 'Alokasi Waktu', value: item.data?.alokasi || '-' },
          { label: 'Tahun / Semester', value: docPeriod(profil) },
          { label: 'Guru Mata Pelajaran', value: user.nama },
        ]}
      />
      <DocSections
        sections={[
          { title: 'Tujuan Pembelajaran', body: item.data?.tujuan || '' },
          { title: 'Alat dan Bahan', body: item.data?.alatBahan || '' },
          { title: 'Langkah Kerja', body: item.data?.langkahKerja || '' },
          { title: 'Pertanyaan / Tugas', body: item.data?.pertanyaan || '' },
          { title: 'Kesimpulan', body: item.data?.kesimpulan || '' },
          { title: 'Petunjuk / Deskripsi', body: item.deskripsi },
        ]}
      />
      {item.tautan ? (
        <p className="mt-4 text-xs">
          <span className="font-semibold">Tautan pendukung: </span>
          {item.tautan}
        </p>
      ) : null}
      <PrintSignature profil={profil} user={user} />
    </div>
  );
}
