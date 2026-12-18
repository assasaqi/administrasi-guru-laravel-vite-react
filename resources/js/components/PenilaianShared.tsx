import type { DokumenModuleItem, LembagaProfil, UserSession } from '@madrasah/shared';
import { PrintKop, PrintSignature } from './PerangkatShared';
import { DocIdentity } from './PelaksanaanShared';

/** Lembar cetak satu dokumen penilaian (kisi-kisi, daftar nilai, analisis, dst.). */
export function PenilaianDocument({
  item,
  profil,
  user,
  title,
}: {
  item: DokumenModuleItem;
  profil?: LembagaProfil;
  user: UserSession;
  title: string;
}) {
  return (
    <div className="print-only text-[var(--text)]">
      <PrintKop profil={profil} title={title} subtitle={`${item.kelas} — ${item.semester}`} />
      <DocIdentity
        rows={[
          { label: 'Mata Pelajaran', value: item.mapel },
          { label: 'Kelas / Fase', value: item.kelas },
          { label: 'Semester', value: item.semester },
          { label: 'Tahun Pelajaran', value: item.tahun },
          { label: 'Jenis Dokumen', value: item.jenis },
          { label: 'Guru Mata Pelajaran', value: item.namaGuru || user.nama },
        ]}
      />
      <section className="mt-4 print-avoid-break">
        <h3 className="text-[10.5pt] font-bold uppercase tracking-wide">Uraian / Keterangan</h3>
        <p className="mt-1 whitespace-pre-line text-justify text-[10.5pt] leading-[1.55]">
          {item.keterangan || '-'}
        </p>
      </section>
      {item.tautan ? (
        <p className="mt-3 text-[10pt]">
          <span className="font-bold">Tautan pendukung: </span>
          {item.tautan}
        </p>
      ) : null}
      <PrintSignature profil={profil} user={user} />
    </div>
  );
}

/** Lembar cetak daftar dokumen penilaian pada satu submenu. */
export function PenilaianListDocument({
  items,
  profil,
  user,
  title,
  subtitle,
}: {
  items: DokumenModuleItem[];
  profil?: LembagaProfil;
  user: UserSession;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="print-only text-[var(--text)]">
      <PrintKop profil={profil} title={title} subtitle={subtitle} />
      <DocIdentity
        rows={[
          { label: 'Nama Guru', value: user.nama },
          { label: 'Mata Pelajaran', value: user.mapel && user.mapel !== '-' ? user.mapel : '-' },
          {
            label: 'Tahun / Semester',
            value: `${profil?.tahunPelajaranAktif || '-'} — Semester ${profil?.semesterAktif || '-'}`,
          },
          { label: 'Jumlah Dokumen', value: `${items.length} dokumen` },
        ]}
      />
      <table className="mt-4 w-full border-collapse text-[9.5pt]">
        <thead>
          <tr>
            {['No', 'Jenis Dokumen', 'Kelas / Fase', 'Semester', 'Tahun', 'Keterangan'].map((head) => (
              <th key={head} className="-normal text-[13px]">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={6} className="border border-black px-2 py-3 text-center">
                Belum ada dokumen tersimpan.
              </td>
            </tr>
          ) : (
            items.map((item, idx) => (
              <tr key={item.id}>
                <td className="border border-black px-1 py-1 text-center">{idx + 1}</td>
                <td className="border border-black px-1 py-1">{item.jenis}</td>
                <td className="border border-black px-1 py-1 text-center">{item.kelas}</td>
                <td className="border border-black px-1 py-1 text-center">{item.semester}</td>
                <td className="border border-black px-1 py-1 text-center">{item.tahun}</td>
                <td className="border border-black px-1 py-1">{item.keterangan || '-'}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <PrintSignature profil={profil} user={user} />
    </div>
  );
}
