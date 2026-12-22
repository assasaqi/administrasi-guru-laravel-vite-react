import type { LembagaProfil, ModulAjarData, UserSession } from '@madrasah/shared';
import { hasDocContent } from '../lib/docTextFormat';
import { RichDocContent } from './DocRichEditor';
import { PrintKop, PrintSignature } from './PerangkatShared';

interface ModulAjarPrintDocumentProps {
  profil?: LembagaProfil;
  user: UserSession;
  judul: string;
  mapel: string;
  kelas: string;
  fase?: string;
  tahun: string;
  semester: string;
  data: ModulAjarData;
}

type SubEntry = {
  title: string;
  kind: 'identity' | 'rich' | 'steps' | 'pustaka';
  value?: string;
  steps?: { title: string; value: string }[];
};

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function formatLetter(index: number): string {
  return `${ALPHA[index] ?? String(index + 1)}.`;
}

/**
 * Format cetak PDF Modul Ajar sesuai kaidah penulisan dokumen resmi Indonesia
 * (PUEBI / Tata Naskah Dinas Kemenag & Kurikulum Merdeka):
 * - Margin A4 jilid kiri (25 mm kiri, 20 mm atas/kanan/bawah)
 * - Times New Roman 11,5 pt, spasi 1,5, rata kanan-kiri (justify)
 * - Penomoran hierarkis konsisten: I/II/III -> A/B/C -> 1/2/3
 * - Identitas Modul sejajar tanda titik dua (:) tanpa garis kotak kaku
 * - Daftar Pustaka dengan indentasi gantung (hanging indent)
 */
export function ModulAjarPrintDocument({
  profil,
  user,
  judul,
  mapel,
  kelas,
  fase = 'D',
  tahun,
  semester,
  data,
}: ModulAjarPrintDocumentProps) {
  const identityRows: [string, string][] = [
    ['Nama Penyusun', user.nama || '-'],
    ['Satuan Pendidikan', profil?.namaMadrasah || '-'],
    ['Tahun Pelajaran', `${tahun || '-'} / Semester ${semester || '-'}`],
    ['Mata Pelajaran', mapel || '-'],
    ['Kelas / Fase', `${kelas || '-'} / Fase ${fase}`],
    ['Topik / Materi Pokok', judul || '-'],
    ...(hasDocContent(data.alokasiWaktu)
      ? ([['Alokasi Waktu', data.alokasiWaktu.trim()]] as [string, string][])
      : []),
    ...(hasDocContent(data.jumlahPertemuan)
      ? ([['Jumlah Pertemuan', data.jumlahPertemuan.trim()]] as [string, string][])
      : []),
  ];

  // I. INFORMASI UMUM
  const infoEntries: SubEntry[] = [
    { title: 'Identitas Modul', kind: 'identity' },
    ...(
      [
        ['Kompetensi Awal', data.kompetensiAwal],
        ['Profil Pelajar Pancasila / KBC', data.profilPelajar],
        ['Sarana dan Prasarana', data.saranaPrasarana],
        ['Target Peserta Didik', data.targetPesertaDidik],
        ['Model dan Pendekatan Pembelajaran', data.modelPembelajaran],
      ] as const
    )
      .filter(([, value]) => hasDocContent(value))
      .map(([title, value]): SubEntry => ({ title, kind: 'rich', value })),
  ];

  // II. KOMPONEN INTI
  const kegiatanSteps = (
    [
      ['Kegiatan Pendahuluan', data.kegiatanPendahuluan],
      ['Kegiatan Inti', data.kegiatanInti],
      ['Kegiatan Penutup', data.kegiatanPenutup],
    ] as const
  )
    .filter(([, value]) => hasDocContent(value))
    .map(([title, value]) => ({ title, value }));

  const pengayaanRemedialSteps = (
    [
      ['Pengayaan', data.pengayaan],
      ['Remedial', data.remedial],
    ] as const
  )
    .filter(([, value]) => hasDocContent(value))
    .map(([title, value]) => ({ title, value }));

  const intiEntries: SubEntry[] = [
    ...(hasDocContent(data.tujuanPembelajaran)
      ? [{ title: 'Tujuan Pembelajaran', kind: 'rich' as const, value: data.tujuanPembelajaran }]
      : []),
    ...(hasDocContent(data.pemahamanBermakna)
      ? [{ title: 'Pemahaman Bermakna', kind: 'rich' as const, value: data.pemahamanBermakna }]
      : []),
    ...(hasDocContent(data.pertanyaanPemantik)
      ? [{ title: 'Pertanyaan Pemantik', kind: 'rich' as const, value: data.pertanyaanPemantik }]
      : []),
    ...(kegiatanSteps.length > 0
      ? [{ title: 'Kegiatan Pembelajaran', kind: 'steps' as const, steps: kegiatanSteps }]
      : []),
    ...(hasDocContent(data.asesmen)
      ? [{ title: 'Asesmen', kind: 'rich' as const, value: data.asesmen }]
      : []),
    ...(pengayaanRemedialSteps.length === 1
      ? [
          {
            title: pengayaanRemedialSteps[0].title,
            kind: 'rich' as const,
            value: pengayaanRemedialSteps[0].value,
          },
        ]
      : pengayaanRemedialSteps.length > 1
        ? [
            {
              title: 'Pengayaan dan Remedial',
              kind: 'steps' as const,
              steps: pengayaanRemedialSteps,
            },
          ]
        : []),
    ...(hasDocContent(data.refleksi)
      ? [{ title: 'Refleksi Guru dan Peserta Didik', kind: 'rich' as const, value: data.refleksi }]
      : []),
  ];

  // III. LAMPIRAN
  const lampiranEntries: SubEntry[] = [
    ...(hasDocContent(data.lampiranLkpd)
      ? [
          {
            title: 'Lembar Kerja Peserta Didik (LKPD)',
            kind: 'rich' as const,
            value: data.lampiranLkpd,
          },
        ]
      : []),
    ...(hasDocContent(data.lampiranBahan)
      ? [
          {
            title: 'Bahan Bacaan / Materi Ajar',
            kind: 'rich' as const,
            value: data.lampiranBahan,
          },
        ]
      : []),
    ...(hasDocContent(data.glosarium)
      ? [{ title: 'Glosarium', kind: 'rich' as const, value: data.glosarium }]
      : []),
    ...(hasDocContent(data.daftarPustaka)
      ? [{ title: 'Daftar Pustaka', kind: 'pustaka' as const, value: data.daftarPustaka }]
      : []),
  ];

  const majorSections: { numeral: string; title: string; entries: SubEntry[] }[] = [
    { numeral: 'I.', title: 'INFORMASI UMUM', entries: infoEntries },
    ...(intiEntries.length > 0
      ? [{ numeral: 'II.', title: 'KOMPONEN INTI', entries: intiEntries }]
      : []),
    ...(lampiranEntries.length > 0
      ? [{ numeral: 'III.', title: 'LAMPIRAN', entries: lampiranEntries }]
      : []),
  ];

  return (
    <article className="print-only modul-print-doc formal-print-doc text-black">
      <PrintKop
        profil={profil}
        title="MODUL AJAR"
        subtitle={`KURIKULUM MERDEKA — ${(mapel || 'MATA PELAJARAN').toUpperCase()}`}
      />

      <div className="modul-print-body">
        {majorSections.map((section) => (
          <section key={section.numeral} className="modul-print-section">
            <h3 className="modul-print-section-title">
              <span className="modul-print-numeral">{section.numeral}</span>
              <span>{section.title}</span>
            </h3>

            <div className="modul-print-entries">
              {section.entries.map((entry, idx) => (
                <div
                  key={`${section.numeral}-${entry.title}`}
                  className={
                    entry.kind === 'identity'
                      ? 'modul-print-entry modul-print-identity'
                      : 'modul-print-entry'
                  }
                >
                  <h4 className="modul-print-sub-title">
                    <span className="modul-print-letter">{formatLetter(idx)}</span>
                    <span>{entry.title}</span>
                  </h4>

                  <div className="modul-print-entry-body">
                    {entry.kind === 'identity' ? (
                      <table className="modul-identity-table">
                        <tbody>
                          {identityRows.map(([label, value]) => (
                            <tr key={label}>
                              <td className="modul-id-label">{label}</td>
                              <td className="modul-id-colon">:</td>
                              <td className="modul-id-value">{value}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : entry.kind === 'steps' && entry.steps ? (
                      <div className="modul-print-steps">
                        {entry.steps.map((step, stepIdx) => (
                          <div key={step.title} className="modul-print-step">
                            <h5 className="modul-print-step-title">
                              <span className="modul-print-step-num">{stepIdx + 1}.</span>
                              <span>{step.title}</span>
                            </h5>
                            <div className="modul-print-step-body">
                              <RichDocContent value={step.value} />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : entry.kind === 'pustaka' ? (
                      <div className="modul-print-pustaka">
                        <RichDocContent value={entry.value} />
                      </div>
                    ) : (
                      <RichDocContent value={entry.value} />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <PrintSignature profil={profil} user={user} />
    </article>
  );
}
