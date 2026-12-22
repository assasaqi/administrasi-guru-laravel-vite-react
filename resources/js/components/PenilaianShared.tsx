import type { DokumenModuleItem, LembagaProfil, UserSession } from '@madrasah/shared';
import { hasDocContent } from '../lib/docTextFormat';
import { RichDocContent } from './DocRichEditor';
import { PrintKop, PrintSignature } from './PerangkatShared';
import { DocIdentity, FormalIdentityTable } from './PelaksanaanShared';

/** Lembar cetak satu dokumen penilaian (kisi-kisi, bank soal, catatan bimbingan, RDM, dst.). */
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
  const identityRows = [
    { label: 'Satuan Pendidikan', value: profil?.namaMadrasah || '-' },
    { label: 'Mata Pelajaran', value: item.mapel || '-' },
    { label: 'Kelas / Fase', value: item.kelas || '-' },
    { label: 'Semester', value: item.semester || '-' },
    { label: 'Tahun Pelajaran', value: item.tahun || '-' },
    { label: 'Jenis Dokumen', value: item.jenis || '-' },
    { label: 'Guru Mata Pelajaran', value: item.namaGuru || user.nama || '-' },
  ];

  return (
    <article className="print-only modul-print-doc formal-print-doc text-black">
      <PrintKop
        profil={profil}
        title={title.toUpperCase()}
        subtitle={`${item.kelas || '-'} — ${item.semester || '-'} (${item.tahun || '-'})`}
      />

      <div className="modul-print-body">
        <div className="modul-print-entries">
          <div className="modul-print-entry modul-print-identity">
            <h4 className="modul-print-sub-title">
              <span className="modul-print-letter">A.</span>
              <span>Identitas Dokumen</span>
            </h4>
            <div className="modul-print-entry-body">
              <FormalIdentityTable rows={identityRows} />
            </div>
          </div>

          <div className="modul-print-entry">
            <h4 className="modul-print-sub-title">
              <span className="modul-print-letter">B.</span>
              <span>Uraian / Keterangan</span>
            </h4>
            <div className="modul-print-entry-body">
              {hasDocContent(item.keterangan) ? (
                <RichDocContent value={item.keterangan} />
              ) : (
                <p className="modul-print-plain">-</p>
              )}
            </div>
          </div>

          {item.tautan ? (
            <div className="modul-print-entry">
              <h4 className="modul-print-sub-title">
                <span className="modul-print-letter">C.</span>
                <span>Tautan Pendukung</span>
              </h4>
              <div className="modul-print-entry-body">
                <p className="modul-print-plain">{item.tautan}</p>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <PrintSignature profil={profil} user={user} />
    </article>
  );
}

/** Lembar cetak daftar dokumen penilaian pada satu submenu. */
export function PenilaianListDocument({
  items,
  profil,
  user,
  title,
  subtitle,
  periodeLabel,
}: {
  items: DokumenModuleItem[];
  profil?: LembagaProfil;
  user: UserSession;
  title: string;
  subtitle: string;
  periodeLabel?: string;
}) {
  return (
    <div className="print-only text-black">
      <PrintKop profil={profil} title={title} subtitle={subtitle} />
      <DocIdentity
        rows={[
          { label: 'Satuan Pendidikan', value: profil?.namaMadrasah || '-' },
          { label: 'Nama Guru', value: user.nama },
          { label: 'Mata Pelajaran', value: user.mapel && user.mapel !== '-' ? user.mapel : '-' },
          {
            label: 'Tahun / Semester',
            value:
              periodeLabel ||
              `${profil?.tahunPelajaranAktif || '-'} / Semester ${profil?.semesterAktif || '-'}`,
          },
          { label: 'Jumlah Dokumen', value: `${items.length} dokumen` },
        ]}
      />
      <table className="mt-4 w-full border-collapse text-[9.5pt]">
        <colgroup className="print-colgroup">
          {['5%', '20%', '14%', '10%', '14%', '37%'].map((width, index) => (
            <col key={index} style={{ width }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {['No', 'Jenis Dokumen', 'Kelas / Fase', 'Semester', 'Tahun', 'Keterangan'].map((head) => (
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
                <td className="border border-black px-1 py-1">
                  <RichDocContent value={item.keterangan} className="doc-rich-table" fallback="-" />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <PrintSignature profil={profil} user={user} />
    </div>
  );
}
