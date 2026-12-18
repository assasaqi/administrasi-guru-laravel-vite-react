import {
  type AtpData,
  type AtpItem,
  type KktpData,
  type KktpItem,
  type ModulAjarData,
  type PerangkatDokumen,
  type UserSession,
} from '@madrasah/shared';
import {
  ArrowLeft,
  CheckCircle,
  CircleNotch,
  FileText,
  FloppyDisk,
  PencilSimple,
  Plus,
  Printer,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useConfirm } from './ConfirmDialog';
import { ModalDialog } from './ModalDialog';
import { TableRowActions } from './TableRowActions';
import {
  PerangkatFilters,
  PerangkatIdentity,
  PrintKop,
  PrintSignature,
  usePerangkatBase,
  type PerangkatBase,
} from './PerangkatShared';

const EMPTY_ATP_ITEM: AtpItem = {
  elemen: '',
  capaianPembelajaran: '',
  tujuanPembelajaran: '',
  alokasiJp: 2,
  keterangan: '',
};

const EMPTY_KKTP_ITEM: KktpItem = {
  tujuanPembelajaran: '',
  kriteria: '',
  perluBimbingan: '',
  cukup: '',
  baik: '',
  sangatBaik: '',
  tindakLanjut: '',
};

const EMPTY_MODUL: ModulAjarData = {
  alokasiWaktu: '',
  jumlahPertemuan: '',
  kompetensiAwal: '',
  profilPelajar: '',
  saranaPrasarana: '',
  targetPesertaDidik: '',
  modelPembelajaran: '',
  tujuanPembelajaran: '',
  pemahamanBermakna: '',
  pertanyaanPemantik: '',
  kegiatanPendahuluan: '',
  kegiatanInti: '',
  kegiatanPenutup: '',
  asesmen: '',
  pengayaan: '',
  remedial: '',
  refleksi: '',
  lampiranLkpd: '',
  lampiranBahan: '',
  glosarium: '',
  daftarPustaka: '',
};

type ModulField = { key: keyof ModulAjarData; label: string; rows?: number; placeholder?: string };

const MODUL_SECTIONS: { title: string; fields: ModulField[] }[] = [
  {
    title: 'A. Informasi Umum',
    fields: [
      { key: 'alokasiWaktu', label: 'Alokasi Waktu', rows: 1, placeholder: 'Contoh: 2 x 40 menit (2 JP)' },
      { key: 'jumlahPertemuan', label: 'Jumlah Pertemuan', rows: 1, placeholder: 'Contoh: 2 pertemuan' },
      { key: 'kompetensiAwal', label: 'Kompetensi Awal', rows: 2, placeholder: 'Contoh: Peserta didik telah memahami konsep dasar tentang ...' },
      { key: 'profilPelajar', label: 'Profil Pelajar Pancasila', rows: 2, placeholder: 'Contoh: Beriman dan bertakwa, bernalar kritis, mandiri, gotong royong' },
      { key: 'saranaPrasarana', label: 'Sarana dan Prasarana', rows: 2, placeholder: 'Contoh: Buku paket, LCD/proyektor, papan tulis, LKPD, alat peraga' },
      { key: 'targetPesertaDidik', label: 'Target Peserta Didik', rows: 2, placeholder: 'Contoh: Peserta didik reguler/umum fase D kelas VII' },
      { key: 'modelPembelajaran', label: 'Model Pembelajaran', rows: 2, placeholder: 'Contoh: Problem Based Learning (PBL) / Discovery Learning / tatap muka' },
    ],
  },
  {
    title: 'B. Komponen Inti',
    fields: [
      { key: 'tujuanPembelajaran', label: 'Tujuan Pembelajaran', rows: 3, placeholder: 'Contoh: Peserta didik mampu menjelaskan/menganalisis ... dengan tepat.' },
      { key: 'pemahamanBermakna', label: 'Pemahaman Bermakna', rows: 2, placeholder: 'Contoh: Materi ini bermanfaat agar peserta didik dapat ... dalam kehidupan sehari-hari.' },
      { key: 'pertanyaanPemantik', label: 'Pertanyaan Pemantik', rows: 2, placeholder: 'Contoh: Apa yang kalian ketahui tentang ...? Mengapa ... penting untuk dipelajari?' },
      { key: 'kegiatanPendahuluan', label: 'Kegiatan Pendahuluan', rows: 3, placeholder: 'Contoh: Guru memberi salam, berdoa, mengecek kehadiran, melakukan apersepsi, dan menyampaikan tujuan pembelajaran (10 menit).' },
      { key: 'kegiatanInti', label: 'Kegiatan Inti', rows: 4, placeholder: 'Contoh: 1) Mengamati materi/contoh. 2) Menanya hal yang belum dipahami. 3) Mengumpulkan informasi/mengerjakan LKPD. 4) Mendiskusikan hasil. 5) Mempresentasikan kesimpulan.' },
      { key: 'kegiatanPenutup', label: 'Kegiatan Penutup', rows: 3, placeholder: 'Contoh: Peserta didik menyimpulkan pembelajaran, guru memberi umpan balik dan tugas, berdoa, salam penutup (10 menit).' },
      { key: 'asesmen', label: 'Asesmen', rows: 3, placeholder: 'Contoh: Diagnostik: tanya jawab awal. Formatif: observasi/latihan. Sumatif: tes tulis atau penugasan.' },
      { key: 'pengayaan', label: 'Pengayaan', rows: 2, placeholder: 'Contoh: Peserta didik yang sudah tuntas diberi soal/tugas pendalaman materi.' },
      { key: 'remedial', label: 'Remedial', rows: 2, placeholder: 'Contoh: Peserta didik yang belum tuntas diberi bimbingan ulang dan latihan tambahan.' },
      { key: 'refleksi', label: 'Refleksi Guru dan Peserta Didik', rows: 2, placeholder: 'Contoh: Guru: Apakah tujuan pembelajaran tercapai? Peserta didik: Apa yang sudah saya pelajari hari ini?' },
    ],
  },
  {
    title: 'C. Lampiran',
    fields: [
      { key: 'lampiranLkpd', label: 'Lembar Kerja Peserta Didik (LKPD)', rows: 3, placeholder: 'Contoh: Tuliskan langkah kerja dan pertanyaan LKPD, atau cantumkan tautan LKPD yang digunakan.' },
      { key: 'lampiranBahan', label: 'Bahan Bacaan / Materi Ajar', rows: 3, placeholder: 'Contoh: Ringkasan materi, bahan bacaan, atau tautan sumber belajar yang relevan.' },
      { key: 'glosarium', label: 'Glosarium', rows: 2, placeholder: 'Contoh: Istilah penting beserta penjelasan singkatnya.' },
      { key: 'daftarPustaka', label: 'Daftar Pustaka', rows: 2, placeholder: 'Contoh: Kemdikbudristek. (2022). Nama Buku. Jakarta: Kementerian Pendidikan.' },
    ],
  },
];

function PageHead({
  title,
  actions,
}: {
  title: string;
  actions?: ReactNode;
}) {
  return (
    <div className="no-print flex flex-wrap items-start justify-between gap-3">
      <h1 className="text-[13px] font-medium">{title}</h1>
      <div className="flex flex-wrap items-center gap-2 max-sm:ms-auto">{actions}</div>
    </div>
  );
}

function PrintButton({ label = 'Cetak' }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="btn-action-icon inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
    >
      <Printer size={16} aria-hidden="true" />
      <span className="max-sm:sr-only">{label}</span>
    </button>
  );
}

function SaveState({
  base,
  dirty,
  onReset,
}: {
  base: PerangkatBase;
  dirty?: boolean;
  onReset?: () => void;
}) {
  const error = base.saveMut.error ?? base.delMut.error;

  return (
    <div className="no-print flex flex-wrap items-center gap-2 text-[11px]">
      {dirty ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-fern-500/15 px-2.5 py-1 font-semibold text-fern-800">
          <WarningCircle size={13} aria-hidden="true" />
          Perubahan belum disimpan
        </span>
      ) : null}
      {dirty && onReset ? (
        <button
          type="button"
          onClick={onReset}
          className="text-[11px] font-medium text-[var(--text-muted)] underline underline-offset-2 hover:text-[var(--text)] cursor-pointer"
        >
          Batalkan perubahan
        </button>
      ) : null}
      {base.saveMut.isPending ? (
        <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
          <CircleNotch size={13} weight="bold" className="animate-spin" aria-hidden="true" />
          Menyimpan...
        </span>
      ) : !dirty && base.saveMut.data?.message ? (
        <span className="inline-flex items-center gap-1 font-medium text-[var(--success)]">
          <CheckCircle size={13} weight="bold" aria-hidden="true" />
          {base.saveMut.data.message}
        </span>
      ) : null}
      {error ? (
        <span className="font-medium text-[var(--danger)]">{error.message}</span>
      ) : null}
    </div>
  );
}

function SaveButton({
  onClick,
  disabled,
  label = 'Simpan Perubahan',
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-60 cursor-pointer"
    >
      <FloppyDisk size={16} weight="bold" aria-hidden="true" />
      <span className="max-sm:sr-only">{label}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* CP & ATP                                                            */
/* ------------------------------------------------------------------ */

function AtpRowForm({
  row,
  onClose,
  onSubmit,
}: {
  row: { index: number | null; item: AtpItem } | null;
  onClose: () => void;
  onSubmit: (item: AtpItem) => void;
}) {
  const [item, setItem] = useState<AtpItem>(EMPTY_ATP_ITEM);

  useEffect(() => {
    if (row) setItem({ ...row.item });
  }, [row]);

  const set = <K extends keyof AtpItem>(key: K, value: AtpItem[K]) =>
    setItem((prev) => ({ ...prev, [key]: value }));

  return (
    <ModalDialog
      open={row !== null}
      onClose={onClose}
      title={row?.index === null ? 'Tambah Baris CP & ATP' : 'Edit Baris CP & ATP'}
    >
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onSubmit({
            ...item,
            alokasiJp: Number.isFinite(item.alokasiJp) ? Math.max(0, item.alokasiJp) : 0,
          });
        }}
        className="space-y-4"
      >
        <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-start sm:gap-4">
          <span className="font-semibold text-[var(--text-muted)] sm:w-40 sm:shrink-0 sm:pt-2.5">
            Elemen
          </span>
          <input
            value={item.elemen}
            onChange={(e) => set('elemen', e.target.value)}
            placeholder="Contoh: Al-Qur'an dan Hadis"
            className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-start sm:gap-4">
          <span className="font-semibold text-[var(--text-muted)] sm:w-40 sm:shrink-0 sm:pt-2.5">
            Capaian Pembelajaran
          </span>
          <textarea
            rows={4}
            value={item.capaianPembelajaran}
            onChange={(e) => set('capaianPembelajaran', e.target.value)}
            placeholder="Rumusan capaian pembelajaran pada elemen ini."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm sm:flex-1"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-start sm:gap-4">
          <span className="font-semibold text-[var(--text-muted)] sm:w-40 sm:shrink-0 sm:pt-2.5">
            Tujuan Pembelajaran *
          </span>
          <textarea
            required
            rows={3}
            value={item.tujuanPembelajaran}
            onChange={(e) => set('tujuanPembelajaran', e.target.value)}
            placeholder="Contoh: Peserta didik dapat membaca Q.S. … dengan tartil."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm sm:flex-1"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-4">
          <span className="font-semibold text-[var(--text-muted)] sm:w-40 sm:shrink-0">
            Alokasi JP *
          </span>
          <input
            type="number"
            required
            min={0}
            max={200}
            value={item.alokasiJp}
            onChange={(e) => set('alokasiJp', Number(e.target.value))}
            className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs sm:flex-row sm:items-start sm:gap-4">
          <span className="font-semibold text-[var(--text-muted)] sm:w-40 sm:shrink-0 sm:pt-2.5">
            Keterangan
          </span>
          <input
            value={item.keterangan}
            onChange={(e) => set('keterangan', e.target.value)}
            placeholder="Opsional: asesmen, proyek, atau catatan lain."
            className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm sm:flex-1"
          />
        </label>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="min-h-[46px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
          >
            {row?.index === null ? 'Tambahkan' : 'Perbarui Baris'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}

export function CpAtpView({ user }: { user: UserSession }) {
  const base = usePerangkatBase('atp', user);
  const confirm = useConfirm();
  const doc = base.items[0] as PerangkatDokumen<AtpData> | undefined;
  const savedItems = doc?.data?.items ?? [];

  const [draft, setDraft] = useState<AtpItem[]>(savedItems);
  const [dirty, setDirty] = useState(false);
  const [rowModal, setRowModal] = useState<{ index: number | null; item: AtpItem } | null>(null);

  useEffect(() => {
    setDraft(savedItems);
    setDirty(false);
    // Draft di-reset hanya saat identitas dokumen yang tersimpan berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id, doc?.updatedAt, base.tahun, base.semester, base.mapel, base.kelas]);

  const totalJp = useMemo(
    () => draft.reduce((sum, item) => sum + (Number(item.alokasiJp) || 0), 0),
    [draft],
  );

  const submitRow = (item: AtpItem) => {
    if (!rowModal) return;
    const index = rowModal.index;
    setDraft((prev) =>
      index === null ? [...prev, item] : prev.map((row, i) => (i === index ? item : row)),
    );
    setDirty(true);
    setRowModal(null);
  };

  const save = async () => {
    try {
      await base.saveMut.mutateAsync({ judul: '', data: { items: draft } satisfies AtpData });
      setDirty(false);
    } catch {
      // Pesan error tampil lewat SaveState.
    }
  };

  return (
    <div className="space-y-5">
      <PageHead title="Capaian Pembelajaran (CP) & Alur Tujuan Pembelajaran (ATP)" />

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-start">
        <PerangkatFilters base={base} />
        <div className="flex flex-wrap items-center gap-2">
          <SaveState
            base={base}
            dirty={dirty}
            onReset={() => {
              setDraft(savedItems);
              setDirty(false);
            }}
          />
          <button
            type="button"
            onClick={() => setRowModal({ index: null, item: EMPTY_ATP_ITEM })}
            disabled={!base.mapel || !base.kelas}
            className="btn-action-icon inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] border border-[var(--primary)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--primary)] hover:bg-[var(--nav-active-bg)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span className="max-sm:sr-only">Tambah Baris</span>
          </button>
          <PrintButton />
          <SaveButton
            onClick={save}
            disabled={base.saveMut.isPending || !base.mapel || !base.kelas}
          />
        </div>
      </div>

      {base.error ? (
        <p className="no-print rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
          {base.error.message}
        </p>
      ) : null}

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] sm:p-5 print:rounded-none print:border-0 print:bg-transparent print:p-0 print:shadow-none">
        <PrintKop
          profil={base.profil}
          title="Capaian Pembelajaran (CP) dan Alur Tujuan Pembelajaran (ATP)"
          subtitle={`Fase D — ${base.mapel || '-'} Kelas ${base.kelas || '-'} — Tahun Pelajaran ${base.tahun} Semester ${base.semester}`}
        />

        <PerangkatIdentity base={base} />

        <h2 className="no-print mb-3 text-sm font-semibold">Daftar CP & ATP</h2>

        <div className="table-wrapper rounded-lg border border-[var(--border-subtle)]">
          <table className="atp-table w-full border-collapse text-left text-[10px] sm:text-xs">
            <thead className="bg-[var(--surface-muted)] text-[13px] font-normal text-[var(--text-muted)]">
              <tr>
                <th className="w-8 border border-[var(--border-subtle)] px-1 py-2 text-center">No</th>
                <th className="w-32 border border-[var(--border-subtle)] px-2 py-2">Elemen</th>
                <th className="border border-[var(--border-subtle)] px-2 py-2">
                  Capaian Pembelajaran
                </th>
                <th className="border border-[var(--border-subtle)] px-2 py-2">
                  Tujuan Pembelajaran
                </th>
                <th className="w-14 border border-[var(--border-subtle)] px-1 py-2 text-center">
                  JP
                </th>
                <th className="w-32 border border-[var(--border-subtle)] px-2 py-2">Keterangan</th>
                <th className="no-print w-10 border border-[var(--border-subtle)] px-1 py-2 text-center">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {draft.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-[11px] text-[var(--text-muted)]">
                    Belum ada baris CP & ATP.
                  </td>
                </tr>
              ) : (
                draft.map((item, index) => (
                  <tr key={index} className="align-top hover:bg-[var(--surface-muted)]/70">
                    <td className="border border-[var(--border-subtle)] px-1 py-2 text-center">
                      {index + 1}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2">
                      {item.elemen || '-'}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2">
                      {item.capaianPembelajaran || '-'}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2 font-medium">
                      {item.tujuanPembelajaran}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-1 py-2 text-center font-normal">
                      {item.alokasiJp}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2">
                      {item.keterangan || '-'}
                    </td>
                    <td className="no-print border border-[var(--border-subtle)] px-1 py-2 text-center">
                      <TableRowActions
                        label={`Aksi ${item.tujuanPembelajaran || `baris ${index + 1}`}`}
                        actions={[
                          {
                            label: 'Edit',
                            icon: <PencilSimple size={15} aria-hidden="true" />,
                            onSelect: () => setRowModal({ index, item }),
                          },
                          {
                            label: 'Hapus',
                            danger: true,
                            icon: <Trash size={15} aria-hidden="true" />,
                            onSelect: async () => {
                              const yakin = await confirm({
                                title: 'Hapus baris CP & ATP?',
                                description: `Baris ${index + 1} akan dihapus dari draft. Dokumen tersimpan baru berubah setelah Anda menekan “Simpan Perubahan”.`,
                              });
                              if (!yakin) return;
                              setDraft((prev) => prev.filter((_, i) => i !== index));
                              setDirty(true);
                            },
                          },
                        ]}
                      >
                        <button
                          type="button"
                          onClick={() => setRowModal({ index, item })}
                          aria-label={`Edit baris ${index + 1}`}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 text-[11px] font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                        >
                          <PencilSimple size={13} aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const yakin = await confirm({
                              title: 'Hapus baris CP & ATP?',
                              description: `Baris ${index + 1} akan dihapus dari draft.`,
                            });
                            if (!yakin) return;
                            setDraft((prev) => prev.filter((_, i) => i !== index));
                            setDirty(true);
                          }}
                          aria-label={`Hapus baris ${index + 1}`}
                          title="Hapus"
                          className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-md border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
                        >
                          <Trash size={13} aria-hidden="true" />
                        </button>
                      </TableRowActions>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {draft.length > 0 ? (
              <tfoot className="bg-[var(--surface-muted)] font-semibold text-[var(--text)]">
                <tr>
                  <td
                    colSpan={4}
                    className="border border-[var(--border-subtle)] px-2 py-2 text-right"
                  >
                    Jumlah
                  </td>
                  <td className="border border-[var(--border-subtle)] px-1 py-2 text-center text-[var(--primary)]">
                    {totalJp}
                  </td>
                  <td
                    colSpan={2}
                    className="border border-[var(--border-subtle)] px-2 py-2 text-[var(--text-muted)]"
                  >
                    Total alokasi {totalJp} JP
                  </td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>

        <PrintSignature profil={base.profil} user={user} />
      </section>

      <AtpRowForm row={rowModal} onClose={() => setRowModal(null)} onSubmit={submitRow} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* KKTP                                                                */
/* ------------------------------------------------------------------ */

const KKTP_LEVELS: { key: keyof KktpItem; label: string; placeholder: string }[] = [
  {
    key: 'perluBimbingan',
    label: 'Perlu Bimbingan',
    placeholder: 'Contoh: Belum mampu mencapai kriteria meskipun dengan bimbingan guru.',
  },
  {
    key: 'cukup',
    label: 'Cukup',
    placeholder: 'Contoh: Mampu mencapai sebagian kriteria dengan bimbingan guru.',
  },
  {
    key: 'baik',
    label: 'Baik',
    placeholder: 'Contoh: Mampu mencapai kriteria pembelajaran secara mandiri dengan tepat.',
  },
  {
    key: 'sangatBaik',
    label: 'Sangat Baik',
    placeholder: 'Contoh: Mampu mencapai kriteria secara lengkap, mandiri, dan dapat memberi contoh.',
  },
];

function KktpRowForm({
  row,
  onClose,
  onSubmit,
}: {
  row: { index: number | null; item: KktpItem } | null;
  onClose: () => void;
  onSubmit: (item: KktpItem) => void;
}) {
  const [item, setItem] = useState<KktpItem>(EMPTY_KKTP_ITEM);

  useEffect(() => {
    if (row) setItem({ ...row.item });
  }, [row]);

  const set = (key: keyof KktpItem, value: string) =>
    setItem((prev) => ({ ...prev, [key]: value }));

  return (
    <ModalDialog
      open={row !== null}
      onClose={onClose}
      title={row?.index === null ? 'Tambah Kriteria KKTP' : 'Edit Kriteria KKTP'}
    >
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onSubmit(item);
        }}
        className="space-y-4"
      >
        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-[var(--text-muted)]">
            Tujuan Pembelajaran *
          </span>
          <textarea
            required
            rows={2}
            value={item.tujuanPembelajaran}
            onChange={(e) => set('tujuanPembelajaran', e.target.value)}
            placeholder="Contoh: Peserta didik mampu menjelaskan pengertian ... dengan benar."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
          />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-[var(--text-muted)]">Kriteria Ketercapaian *</span>
          <textarea
            required
            rows={2}
            value={item.kriteria}
            onChange={(e) => set('kriteria', e.target.value)}
            placeholder="Contoh: Menyebutkan dan menjelaskan minimal 3 contoh/ciri ... secara tepat."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          {KKTP_LEVELS.map((level) => (
            <label key={level.key} className="block text-xs">
              <span className="mb-1 block font-semibold text-[var(--text-muted)]">{level.label}</span>
              <textarea
                rows={2}
                value={String(item[level.key] ?? '')}
                onChange={(e) => set(level.key, e.target.value)}
                placeholder={level.placeholder}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm"
              />
            </label>
          ))}
        </div>

        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-[var(--text-muted)]">
            Tindak Lanjut / Keterangan
          </span>
          <input
            value={item.tindakLanjut}
            onChange={(e) => set('tindakLanjut', e.target.value)}
            placeholder="Contoh: Remedial/perbaikan, pengayaan, atau bimbingan tambahan."
            className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
          />
        </label>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="min-h-[46px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
          >
            {row?.index === null ? 'Tambahkan' : 'Perbarui'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}

export function KktpView({ user }: { user: UserSession }) {
  const base = usePerangkatBase('kktp', user);
  const confirm = useConfirm();
  const doc = base.items[0] as PerangkatDokumen<KktpData> | undefined;
  const savedItems = doc?.data?.items ?? [];

  const [draft, setDraft] = useState<KktpItem[]>(savedItems);
  const [dirty, setDirty] = useState(false);
  const [rowModal, setRowModal] = useState<{ index: number | null; item: KktpItem } | null>(null);

  useEffect(() => {
    setDraft(savedItems);
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id, doc?.updatedAt, base.tahun, base.semester, base.mapel, base.kelas]);

  const submitRow = (item: KktpItem) => {
    if (!rowModal) return;
    const index = rowModal.index;
    setDraft((prev) =>
      index === null ? [...prev, item] : prev.map((row, i) => (i === index ? item : row)),
    );
    setDirty(true);
    setRowModal(null);
  };

  const save = async () => {
    try {
      await base.saveMut.mutateAsync({ judul: '', data: { items: draft } satisfies KktpData });
      setDirty(false);
    } catch {
      // Pesan error tampil lewat SaveState.
    }
  };

  return (
    <div className="space-y-5">
      {/* Empat kolom rubrik butuh halaman mendatar saat dicetak. */}
      <style>{'@media print { @page { size: A4 landscape; margin: 10mm; } }'}</style>

      <PageHead title="Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)" />

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-start">
        <PerangkatFilters base={base} />
        <div className="flex flex-wrap items-center gap-2">
          <SaveState
            base={base}
            dirty={dirty}
            onReset={() => {
              setDraft(savedItems);
              setDirty(false);
            }}
          />
          <button
            type="button"
            onClick={() => setRowModal({ index: null, item: EMPTY_KKTP_ITEM })}
            disabled={!base.mapel || !base.kelas}
            className="btn-action-icon inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] border border-[var(--primary)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--primary)] hover:bg-[var(--nav-active-bg)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span className="max-sm:sr-only">Tambah Kriteria</span>
          </button>
          <PrintButton />
          <SaveButton
            onClick={save}
            disabled={base.saveMut.isPending || !base.mapel || !base.kelas}
          />
        </div>
      </div>

      {base.error ? (
        <p className="no-print rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
          {base.error.message}
        </p>
      ) : null}

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] sm:p-5 print:rounded-none print:border-0 print:bg-transparent print:p-0 print:shadow-none">
        <PrintKop
          profil={base.profil}
          title="Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)"
          subtitle={`Fase D — ${base.mapel || '-'} Kelas ${base.kelas || '-'} — Tahun Pelajaran ${base.tahun} Semester ${base.semester}`}
        />

        <PerangkatIdentity base={base} />

        <h2 className="no-print mb-3 text-sm font-semibold">Daftar Kriteria KKTP</h2>

        <div className="table-wrapper rounded-lg border border-[var(--border-subtle)]">
          <table className="perangkat-matrix kktp-table w-full min-w-[980px] border-collapse text-left text-[10px] sm:text-xs">
            <thead className="bg-[var(--surface-muted)] text-[13px] font-normal text-[var(--text-muted)]">
              <tr>
                <th className="w-8 border border-[var(--border-subtle)] px-1 py-2 text-center">No</th>
                <th className="border border-[var(--border-subtle)] px-2 py-2">Tujuan Pembelajaran</th>
                <th className="border border-[var(--border-subtle)] px-2 py-2">Kriteria</th>
                {KKTP_LEVELS.map((level) => (
                  <th key={level.key} className="border border-[var(--border-subtle)] px-2 py-2">
                    {level.label}
                  </th>
                ))}
                <th className="w-28 border border-[var(--border-subtle)] px-2 py-2">Tindak Lanjut</th>
                <th className="no-print w-10 border border-[var(--border-subtle)] px-1 py-2 text-center">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {draft.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-8 text-center text-[11px] text-[var(--text-muted)]">
                    Belum ada kriteria KKTP.
                  </td>
                </tr>
              ) : (
                draft.map((item, index) => (
                  <tr key={index} className="align-top hover:bg-[var(--surface-muted)]/70">
                    <td className="border border-[var(--border-subtle)] px-1 py-2 text-center">
                      {index + 1}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2 font-medium">
                      {item.tujuanPembelajaran}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2">
                      {item.kriteria || '-'}
                    </td>
                    {KKTP_LEVELS.map((level) => (
                      <td key={level.key} className="border border-[var(--border-subtle)] px-2 py-2">
                        {String(item[level.key] ?? '') || '-'}
                      </td>
                    ))}
                    <td className="border border-[var(--border-subtle)] px-2 py-2">
                      {item.tindakLanjut || '-'}
                    </td>
                    <td className="no-print border border-[var(--border-subtle)] px-1 py-2 text-center">
                      <TableRowActions
                        label={`Aksi ${item.tujuanPembelajaran || `baris ${index + 1}`}`}
                        actions={[
                          {
                            label: 'Edit',
                            icon: <PencilSimple size={15} aria-hidden="true" />,
                            onSelect: () => setRowModal({ index, item }),
                          },
                          {
                            label: 'Hapus',
                            danger: true,
                            icon: <Trash size={15} aria-hidden="true" />,
                            onSelect: async () => {
                              const yakin = await confirm({
                                title: 'Hapus kriteria KKTP?',
                                description: `Baris ${index + 1} akan dihapus dari draft. Dokumen tersimpan baru berubah setelah Anda menekan “Simpan Perubahan”.`,
                              });
                              if (!yakin) return;
                              setDraft((prev) => prev.filter((_, i) => i !== index));
                              setDirty(true);
                            },
                          },
                        ]}
                      >
                        <button
                          type="button"
                          onClick={() => setRowModal({ index, item })}
                          aria-label={`Edit baris ${index + 1}`}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 text-[11px] font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                        >
                          <PencilSimple size={13} aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const yakin = await confirm({
                              title: 'Hapus kriteria KKTP?',
                              description: `Baris ${index + 1} akan dihapus dari draft.`,
                            });
                            if (!yakin) return;
                            setDraft((prev) => prev.filter((_, i) => i !== index));
                            setDirty(true);
                          }}
                          aria-label={`Hapus baris ${index + 1}`}
                          title="Hapus"
                          className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-md border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
                        >
                          <Trash size={13} aria-hidden="true" />
                        </button>
                      </TableRowActions>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PrintSignature profil={base.profil} user={user} />
      </section>

      <KktpRowForm row={rowModal} onClose={() => setRowModal(null)} onSubmit={submitRow} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modul Ajar                                                          */
/* ------------------------------------------------------------------ */

type ModulEditor = { id: number | null; judul: string; data: ModulAjarData };

export function ModulAjarView({ user }: { user: UserSession }) {
  const base = usePerangkatBase('modul', user);
  const confirm = useConfirm();
  const docs = base.items as PerangkatDokumen<ModulAjarData>[];

  const [editor, setEditor] = useState<ModulEditor | null>(null);
  const [formErr, setFormErr] = useState('');

  // Ganti filter = dokumen lain; jangan biarkan draft lama terbawa.
  useEffect(() => {
    setEditor(null);
    setFormErr('');
  }, [base.tahun, base.semester, base.mapel, base.kelas]);

  const openNew = () => {
    setFormErr('');
    setEditor({ id: null, judul: '', data: { ...EMPTY_MODUL } });
  };

  const openEdit = (doc: PerangkatDokumen<ModulAjarData>) => {
    setFormErr('');
    setEditor({
      id: doc.id,
      judul: doc.judul,
      data: { ...EMPTY_MODUL, ...(doc.data ?? {}) },
    });
  };

  const setField = (key: keyof ModulAjarData, value: string) =>
    setEditor((prev) => (prev ? { ...prev, data: { ...prev.data, [key]: value } } : prev));

  const handleSave = async () => {
    if (!editor) return;
    const judul = editor.judul.trim();
    if (!judul) {
      setFormErr('Topik / judul modul wajib diisi.');
      return;
    }

    setFormErr('');
    try {
      const result = await base.saveMut.mutateAsync({ judul, data: editor.data });
      setEditor((prev) => (prev ? { ...prev, id: result.id, judul } : prev));
    } catch {
      // Pesan error sudah ditampilkan dari state mutasi.
    }
  };

  if (editor) {
    const printSubtitle = `${editor.judul ? `Topik: ${editor.judul} — ` : ''}${base.mapel || '-'} — Kelas ${base.kelas || '-'} — Fase D — ${base.tahun} Semester ${base.semester}`;

    return (
      <div className="space-y-5">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-start">
          <button
            type="button"
            onClick={() => setEditor(null)}
            className="btn-action inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] px-3 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Daftar Modul
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <SaveState base={base} />
            <PrintButton />
            <SaveButton
              onClick={() => void handleSave()}
              disabled={base.saveMut.isPending || !base.mapel || !base.kelas}
              label="Simpan Modul"
            />
          </div>
        </div>

        <p className="no-print text-xs text-[var(--text-muted)]">
          {editor.id === null
            ? 'Modul baru — isi komponen lalu simpan untuk menambahkannya ke daftar.'
            : `Mengedit modul “${editor.judul}”.`}
        </p>

        {formErr ? (
          <p className="no-print rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
            {formErr}
          </p>
        ) : null}

        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] sm:p-5 print:rounded-none print:border-0 print:bg-transparent print:p-0 print:shadow-none">
          <PrintKop profil={base.profil} title="Modul Ajar" subtitle={printSubtitle} />

          <PerangkatIdentity base={base} />

          <div className="no-print mb-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-3">
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-[var(--text-muted)]">
                Topik / Judul Modul *
              </span>
              <input
                value={editor.judul}
                onChange={(e) => setEditor({ ...editor, judul: e.target.value })}
                placeholder="Contoh: Meneladani Sifat Nabi Muhammad saw."
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              />
            </label>
          </div>

          <div className="no-print space-y-4">
            {MODUL_SECTIONS.map((section) => (
              <fieldset
                key={section.title}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-4"
              >
                <legend className="px-1 text-sm font-semibold text-[var(--text)]">
                  {section.title}
                </legend>
                <div className="mt-2 space-y-3">
                  {section.fields.map((field) => (
                    <label key={field.key} className="block text-xs">
                      <span className="mb-1 block font-semibold text-[var(--text-muted)]">
                        {field.label}
                      </span>
                      <textarea
                        rows={field.rows ?? 2}
                        value={editor.data[field.key] ?? ''}
                        onChange={(e) => setField(field.key, e.target.value)}
                        placeholder={field.placeholder}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-sm"
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>

          <div className="print-only mt-4 text-[10px] leading-relaxed">
            {MODUL_SECTIONS.map((section) => {
              const filled = section.fields.filter(
                (field) => String(editor.data[field.key] ?? '').trim() !== '',
              );
              if (filled.length === 0) return null;

              return (
                <section key={section.title} className="mb-3 break-inside-avoid">
                  <h3 className="mb-1 border-b border-black text-[11px] font-bold uppercase">
                    {section.title}
                  </h3>
                  <dl className="space-y-1">
                    {filled.map((field) => (
                      <div key={field.key}>
                        <dt className="font-semibold">{field.label}</dt>
                        <dd className="whitespace-pre-line">
                          {String(editor.data[field.key] ?? '')}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              );
            })}
          </div>

          <PrintSignature profil={base.profil} user={user} />
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHead title="Modul Ajar" />

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-start">
        <PerangkatFilters base={base} />
        <button
          type="button"
          onClick={openNew}
          disabled={!base.mapel || !base.kelas}
          className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
        >
          <Plus size={16} weight="bold" aria-hidden="true" />
          <span className="max-sm:sr-only">Buat Modul Ajar</span>
        </button>
      </div>

      {base.error ? (
        <p className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
          {base.error.message}
        </p>
      ) : null}

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] sm:p-5">
        <h2 className="mb-3 text-sm font-semibold">Daftar Modul Ajar</h2>

        {base.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-[var(--text-muted)]">
            <CircleNotch size={18} weight="bold" className="animate-spin" aria-hidden="true" />
            Memuat modul ajar...
          </div>
        ) : docs.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-10 text-center">
            <FileText size={34} className="text-[var(--text-muted)]" aria-hidden="true" />
            <p className="text-sm font-semibold">Belum ada modul ajar</p>
          </div>
        ) : (
          <div className="table-wrapper rounded-lg border border-[var(--border-subtle)]">
            <table className="w-full border-collapse text-left text-[10px] sm:text-xs">
              <thead className="bg-[var(--surface-muted)] text-[13px] font-normal text-[var(--text-muted)]">
                <tr>
                  <th className="w-8 border border-[var(--border-subtle)] px-1 py-2 text-center">No</th>
                  <th className="border border-[var(--border-subtle)] px-2 py-2">Topik / Judul Modul</th>
                  <th className="w-28 border border-[var(--border-subtle)] px-2 py-2">Alokasi Waktu</th>
                  <th className="w-24 border border-[var(--border-subtle)] px-2 py-2 text-center">
                    Pertemuan
                  </th>
                  <th className="w-32 border border-[var(--border-subtle)] px-2 py-2">
                    Terakhir Diubah
                  </th>
                  <th className="w-10 border border-[var(--border-subtle)] px-1 py-2 text-center">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {docs.map((doc, index) => (
                  <tr key={doc.id} className="align-top hover:bg-[var(--surface-muted)]/70">
                    <td className="border border-[var(--border-subtle)] px-1 py-2 text-center">
                      {index + 1}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2 font-medium">
                      {doc.judul || '-'}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2">
                      {doc.data.alokasiWaktu || '-'}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2 text-center">
                      {doc.data.jumlahPertemuan || '-'}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2">
                      {formatUpdatedAt(doc.updatedAt)}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-1 py-2 text-center">
                      <TableRowActions
                        label={`Aksi modul ${doc.judul}`}
                        actions={[
                          {
                            label: 'Edit',
                            icon: <PencilSimple size={15} aria-hidden="true" />,
                            onSelect: () => openEdit(doc),
                          },
                          {
                            label: 'Hapus',
                            danger: true,
                            disabled: base.delMut.isPending,
                            icon:
                              base.delMut.isPending && base.delMut.variables === doc.id ? (
                                <CircleNotch
                                  size={15}
                                  weight="bold"
                                  className="animate-spin"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Trash size={15} aria-hidden="true" />
                              ),
                            onSelect: async () => {
                              const yakin = await confirm({
                                title: 'Hapus modul ajar?',
                                description: `Modul “${doc.judul}” akan dihapus permanen.`,
                              });
                              if (yakin) base.delMut.mutate(doc.id);
                            },
                          },
                        ]}
                      >
                        <button
                          type="button"
                          onClick={() => openEdit(doc)}
                          aria-label={`Edit modul ${doc.judul}`}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 text-[11px] font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                        >
                          <PencilSimple size={13} aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const yakin = await confirm({
                              title: 'Hapus modul ajar?',
                              description: `Modul “${doc.judul}” akan dihapus permanen.`,
                            });
                            if (yakin) base.delMut.mutate(doc.id);
                          }}
                          aria-label={`Hapus modul ${doc.judul}`}
                          title="Hapus"
                          disabled={base.delMut.isPending}
                          className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-md border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
                        >
                          {base.delMut.isPending && base.delMut.variables === doc.id ? (
                            <CircleNotch
                              size={13}
                              weight="bold"
                              className="animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Trash size={13} aria-hidden="true" />
                          )}
                        </button>
                      </TableRowActions>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function formatUpdatedAt(value: string): string {
  if (!value) return '-';
  const date = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

