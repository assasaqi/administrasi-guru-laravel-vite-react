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
  Eye,
  FileText,
  FloppyDisk,
  PencilSimple,
  Plus,
  Printer,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api } from '../lib/api';
import {
  extractPlainText,
  hasDocContent,
  normalizeDocHtml,
  stripFormattingKeepStructure,
  tidyDocContent,
} from '../lib/docTextFormat';
import { useConfirm } from './ConfirmDialog';
import { DocPreviewModal } from './DocPreviewModal';
import {
  applyEditorCommand,
  DEFAULT_FORMAT_STATE,
  DocFormatToolbar,
  DocRichField,
  queryEditorFormatState,
  RichDocContent,
  useRichMultiForm,
  type DocCommand,
  type DocFormatState,
} from './DocRichEditor';
import { ModalDialog } from './ModalDialog';
import { ModulAjarPrintDocument } from './ModulAjarPrintDocument';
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

type ModulField = {
  key: keyof ModulAjarData;
  label: string;
  rows?: number;
  placeholder?: string;
  inputType?: 'text' | 'textarea';
  fullWidth?: boolean;
};

const MODUL_SECTIONS: { title: string; fields: ModulField[] }[] = [
  {
    title: 'A. Informasi Umum',
    fields: [
      { key: 'alokasiWaktu', label: 'Alokasi Waktu', inputType: 'text', placeholder: 'Contoh: 2 x 40 menit (2 JP)' },
      { key: 'jumlahPertemuan', label: 'Jumlah Pertemuan', inputType: 'text', placeholder: 'Contoh: 2 pertemuan' },
      { key: 'kompetensiAwal', label: 'Kompetensi Awal', rows: 3, placeholder: 'Contoh: Peserta didik telah memahami konsep dasar tentang ...' },
      { key: 'profilPelajar', label: 'Profil Pelajar Pancasila / KBC', rows: 3, placeholder: 'Contoh: Beriman dan bertakwa, bernalar kritis, mandiri, gotong royong' },
      { key: 'saranaPrasarana', label: 'Sarana dan Prasarana', rows: 3, placeholder: 'Contoh: Buku paket, LCD/proyektor, papan tulis, LKPD, alat peraga' },
      { key: 'targetPesertaDidik', label: 'Target Peserta Didik', rows: 3, placeholder: 'Contoh: Peserta didik reguler/umum fase D kelas VII' },
      { key: 'modelPembelajaran', label: 'Model & Pendekatan Pembelajaran', rows: 3, fullWidth: true, placeholder: 'Contoh: Problem Based Learning (PBL) / Discovery Learning / Deep Learning' },
    ],
  },
  {
    title: 'B. Komponen Inti',
    fields: [
      { key: 'tujuanPembelajaran', label: 'Tujuan Pembelajaran', rows: 3, fullWidth: true, placeholder: 'Contoh: Peserta didik mampu menjelaskan/menganalisis ... dengan tepat.' },
      { key: 'pemahamanBermakna', label: 'Pemahaman Bermakna', rows: 3, placeholder: 'Contoh: Materi ini bermanfaat agar peserta didik dapat ... dalam kehidupan sehari-hari.' },
      { key: 'pertanyaanPemantik', label: 'Pertanyaan Pemantik', rows: 3, placeholder: 'Contoh: Apa yang kalian ketahui tentang ...? Mengapa ... penting untuk dipelajari?' },
      { key: 'kegiatanPendahuluan', label: 'Kegiatan Pendahuluan', rows: 3, fullWidth: true, placeholder: 'Contoh: Guru memberi salam, berdoa, mengecek kehadiran, melakukan apersepsi, dan menyampaikan tujuan pembelajaran (10 menit).' },
      { key: 'kegiatanInti', label: 'Kegiatan Inti', rows: 5, fullWidth: true, placeholder: 'Contoh: 1) Mengamati materi/contoh. 2) Menanya hal yang belum dipahami. 3) Mengumpulkan informasi/mengerjakan LKPD. 4) Mendiskusikan hasil. 5) Mempresentasikan kesimpulan.' },
      { key: 'kegiatanPenutup', label: 'Kegiatan Penutup', rows: 3, fullWidth: true, placeholder: 'Contoh: Peserta didik menyimpulkan pembelajaran, guru memberi umpan balik dan tugas, berdoa, salam penutup (10 menit).' },
      { key: 'asesmen', label: 'Asesmen', rows: 3, fullWidth: true, placeholder: 'Contoh: Diagnostik: tanya jawab awal. Formatif: observasi/latihan. Sumatif: tes tulis atau penugasan.' },
      { key: 'pengayaan', label: 'Pengayaan', rows: 3, placeholder: 'Contoh: Peserta didik yang sudah tuntas diberi soal/tugas pendalaman materi.' },
      { key: 'remedial', label: 'Remedial', rows: 3, placeholder: 'Contoh: Peserta didik yang belum tuntas diberi bimbingan ulang dan latihan tambahan.' },
      { key: 'refleksi', label: 'Refleksi Guru dan Peserta Didik', rows: 3, fullWidth: true, placeholder: 'Contoh: Guru: Apakah tujuan pembelajaran tercapai? Peserta didik: Apa yang sudah saya pelajari hari ini?' },
    ],
  },
  {
    title: 'C. Lampiran',
    fields: [
      { key: 'lampiranLkpd', label: 'Lembar Kerja Peserta Didik (LKPD)', rows: 3, fullWidth: true, placeholder: 'Contoh: Tuliskan langkah kerja dan pertanyaan LKPD, atau cantumkan tautan LKPD yang digunakan.' },
      { key: 'lampiranBahan', label: 'Bahan Bacaan / Materi Ajar', rows: 3, fullWidth: true, placeholder: 'Contoh: Ringkasan materi, bahan bacaan, atau tautan sumber belajar yang relevan.' },
      { key: 'glosarium', label: 'Glosarium', rows: 3, placeholder: 'Contoh: Istilah penting beserta penjelasan singkatnya.' },
      { key: 'daftarPustaka', label: 'Daftar Pustaka', rows: 3, placeholder: 'Contoh: Kemdikbudristek. (2022). Nama Buku. Jakarta: Kementerian Pendidikan.' },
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
    <div className="no-print flex flex-wrap items-start justify-between gap-3 max-sm:flex-col max-sm:items-center max-sm:text-center">
      <h1 className="text-[13px] font-medium">{title}</h1>
      <div className="action-row-scroll max-sm:mx-auto">{actions}</div>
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
      <span>{label}</span>
    </button>
  );
}

function SaveState({
  base,
  dirty,
  onReset,
  extraError,
}: {
  base: PerangkatBase;
  dirty?: boolean;
  onReset?: () => void;
  extraError?: string;
}) {
  const errMessage = extraError || (base.saveMut.error ?? base.delMut.error)?.message;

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
      ) : !dirty && !errMessage && base.saveMut.data?.message ? (
        <span className="inline-flex items-center gap-1 font-medium text-[var(--success)]">
          <CheckCircle size={13} weight="bold" aria-hidden="true" />
          {base.saveMut.data.message}
        </span>
      ) : null}
      {errMessage ? <span className="font-medium text-[var(--danger)]">{errMessage}</span> : null}
    </div>
  );
}

function SaveButton({
  onClick,
  disabled,
  label = 'Simpan',
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
  alwaysShowLabel?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="btn-add inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-4 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-60 sm:px-5 cursor-pointer"
    >
      <FloppyDisk size={16} weight="bold" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* CP & ATP                                                            */
/* ------------------------------------------------------------------ */

const ATP_RICH_KEYS = ['capaianPembelajaran', 'tujuanPembelajaran'] as const;
type AtpRichKey = (typeof ATP_RICH_KEYS)[number];
const ATP_RICH_LABELS: Record<AtpRichKey, string> = {
  capaianPembelajaran: 'Capaian Pembelajaran',
  tujuanPembelajaran: 'Tujuan Pembelajaran',
};

function AtpRowForm({
  row,
  isSaving,
  saveError,
  onClose,
  onSubmit,
}: {
  row: { index: number | null; item: AtpItem } | null;
  isSaving: boolean;
  saveError?: string;
  onClose: () => void;
  onSubmit: (item: AtpItem) => Promise<void>;
}) {
  const confirm = useConfirm();
  const [item, setItem] = useState<AtpItem>(EMPTY_ATP_ITEM);
  const [formErr, setFormErr] = useState('');

  useEffect(() => {
    if (row) {
      setItem({ ...row.item });
      setFormErr('');
    }
  }, [row]);

  const isDirty = useMemo(() => {
    if (!row) return false;
    return (
      item.elemen !== row.item.elemen ||
      item.capaianPembelajaran !== row.item.capaianPembelajaran ||
      item.tujuanPembelajaran !== row.item.tujuanPembelajaran ||
      item.alokasiJp !== row.item.alokasiJp ||
      item.keterangan !== row.item.keterangan
    );
  }, [row, item]);

  const handleCancel = async () => {
    if (isDirty) {
      const yakin = await confirm({
        title: 'Buang perubahan?',
        description: 'Perubahan pada baris CP & ATP belum disimpan dan akan hilang.',
        confirmLabel: 'Ya, Tutup',
      });
      if (!yakin) return;
    }
    onClose();
  };

  const set = <K extends keyof AtpItem>(key: K, value: AtpItem[K]) =>
    setItem((prev) => ({ ...prev, [key]: value }));

  const rich = useRichMultiForm<AtpRichKey>({
    keys: ATP_RICH_KEYS,
    labels: ATP_RICH_LABELS,
    getValue: (key) => item[key] ?? '',
    applyValues: (patch) => setItem((prev) => ({ ...prev, ...patch })),
    resetTrigger: row,
  });

  const cpBind = rich.bindField('capaianPembelajaran');
  const tpBind = rich.bindField('tujuanPembelajaran');

  return (
    <ModalDialog
      open={row !== null}
      onClose={onClose}
      size="lg"
      title={row?.index === null ? 'Tambah Baris CP & ATP' : 'Edit Baris CP & ATP'}
    >
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!hasDocContent(item.tujuanPembelajaran)) {
            setFormErr('Tujuan Pembelajaran wajib diisi.');
            tpBind.focus();
            return;
          }
          setFormErr('');
          void onSubmit({
            ...item,
            alokasiJp: Number.isFinite(item.alokasiJp) ? Math.max(0, item.alokasiJp) : 0,
          });
        }}
        className="space-y-4"
      >
        {formErr || saveError ? (
          <p role="alert" className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
            {formErr || saveError}
          </p>
        ) : null}

        <div className="form-grid-2">
          <label className="form-field">
            <span className="form-label">Elemen</span>
            <input
              value={item.elemen}
              onChange={(e) => set('elemen', e.target.value)}
              placeholder="Contoh: Al-Qur'an dan Hadis"
              className="form-control"
            />
          </label>
          <label className="form-field">
            <span className="form-label">Alokasi JP *</span>
            <input
              type="number"
              required
              min={0}
              max={200}
              value={item.alokasiJp}
              onChange={(e) => set('alokasiJp', Number(e.target.value))}
              className="form-control"
            />
          </label>
        </div>

        <DocFormatToolbar
          activeFieldId={rich.activeKey ? `atp-${rich.activeKey}` : undefined}
          activeFieldLabel={rich.activeFieldLabel}
          formatState={rich.formatState}
          onCommand={rich.onCommand}
          onTidyActive={rich.tidyActive}
          onClearActiveFormat={rich.clearActiveFormat}
          onTidyAll={rich.tidyAll}
          feedbackMessage={rich.feedback}
          canUndo={rich.canUndo}
          onUndo={rich.undo}
          compact
          ariaLabel="Alat format tulisan CP dan ATP"
        />

        <div className="form-field">
          <span
            id="atp-lbl-cp"
            onClick={cpBind.focus}
            className="form-label cursor-pointer"
          >
            Capaian Pembelajaran
          </span>
          <DocRichField
            id="atp-capaianPembelajaran"
            labelId="atp-lbl-cp"
            minRows={4}
            value={item.capaianPembelajaran}
            onChange={(val) => set('capaianPembelajaran', val)}
            placeholder="Rumusan capaian pembelajaran pada elemen ini."
            onActivate={cpBind.onActivate}
            onSelectionChange={cpBind.onSelectionChange}
            registerElement={cpBind.registerElement}
          />
        </div>

        <div className="form-field">
          <span
            id="atp-lbl-tp"
            onClick={tpBind.focus}
            className="form-label cursor-pointer"
          >
            Tujuan Pembelajaran *
          </span>
          <DocRichField
            id="atp-tujuanPembelajaran"
            labelId="atp-lbl-tp"
            minRows={3}
            value={item.tujuanPembelajaran}
            onChange={(val) => set('tujuanPembelajaran', val)}
            placeholder="Contoh: Peserta didik dapat membaca Q.S. … dengan tartil."
            onActivate={tpBind.onActivate}
            onSelectionChange={tpBind.onSelectionChange}
            registerElement={tpBind.registerElement}
          />
        </div>

        <label className="form-field">
          <span className="form-label">Keterangan</span>
          <input
            value={item.keterangan}
            onChange={(e) => set('keterangan', e.target.value)}
            placeholder="Opsional: bab, materi pokok, atau catatan lain."
            className="form-control"
          />
        </label>

        <div className="form-actions">
          <button
            type="button"
            onClick={() => void handleCancel()}
            className="min-h-[44px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-[44px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? 'Menyimpan...' : 'Simpan'}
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
  const items = doc?.data?.items ?? [];

  const [rowModal, setRowModal] = useState<{ index: number | null; item: AtpItem } | null>(null);
  const [previewRow, setPreviewRow] = useState<{ index: number; item: AtpItem } | null>(null);
  const { reset: resetAtpSaveMut } = base.saveMut;

  useEffect(() => {
    setRowModal(null);
    setPreviewRow(null);
    resetAtpSaveMut();
  }, [base.tahun, base.semester, base.mapel, base.kelas, resetAtpSaveMut]);

  const docFase = doc?.fase || 'D';

  const totalJp = useMemo(
    () => items.reduce((sum, item) => sum + (Number(item.alokasiJp) || 0), 0),
    [items],
  );

  const submitRow = async (item: AtpItem) => {
    if (!rowModal) return;
    const index = rowModal.index;
    const nextItems =
      index === null ? [...items, item] : items.map((row, i) => (i === index ? item : row));
    try {
      await base.saveMut.mutateAsync({ judul: '', data: { items: nextItems } satisfies AtpData });
      setRowModal(null);
    } catch {
      // Pesan error tampil di modal.
    }
  };

  const deleteRow = async (index: number) => {
    const nextItems = items.filter((_, i) => i !== index);
    try {
      await base.saveMut.mutateAsync({ judul: '', data: { items: nextItems } satisfies AtpData });
    } catch {
      // Pesan error tampil lewat SaveState.
    }
  };

  return (
    <div className="space-y-5">
      <PageHead title="Capaian Pembelajaran (CP) & Alur Tujuan Pembelajaran (ATP)" />

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-center">
        <PerangkatFilters base={base} fase={docFase} />
        <div className="action-row-scroll max-sm:mx-auto">
          <SaveState base={base} />
          <PrintButton />
          <button
            type="button"
            onClick={() => {
              base.saveMut.reset();
              setRowModal({ index: null, item: EMPTY_ATP_ITEM });
            }}
            disabled={!base.mapel || !base.kelas}
            className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span>Tambah Baris</span>
          </button>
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
          subtitle={`Fase ${docFase} — ${base.mapel || '-'} Kelas ${base.kelas || '-'} — Tahun Pelajaran ${base.tahun} Semester ${base.semester}`}
        />

        <PerangkatIdentity base={base} fase={docFase} />

        <h2 className="no-print mb-3 text-sm font-semibold">Daftar CP & ATP</h2>

        <div
          tabIndex={0}
          role="region"
          aria-label="Tabel CP dan ATP"
          className="table-wrapper rounded-lg border border-[var(--border-subtle)]"
        >
          <table className="atp-table table-fixed w-full border-collapse text-left text-[10px] sm:text-[11.5px] leading-snug">
            <colgroup className="print-colgroup">
              {['4%', '17%', '21%', '27%', '6%', '25%', '0%'].map((width, index) => (
                <col key={index} style={{ width }} />
              ))}
            </colgroup>
            <thead className="bg-[var(--surface-muted)] text-[11.5px] font-medium text-[var(--text-muted)]">
              <tr>
                <th className="w-[3%] border border-[var(--border-subtle)] px-1 py-1.5 text-center">No</th>
                <th className="w-[12%] border border-[var(--border-subtle)] px-2 py-1.5">Elemen</th>
                <th className="w-[30%] border border-[var(--border-subtle)] px-2 py-1.5">
                  Capaian Pembelajaran
                </th>
                <th className="w-[30%] border border-[var(--border-subtle)] px-2 py-1.5">
                  Tujuan Pembelajaran
                </th>
                <th className="w-[4%] border border-[var(--border-subtle)] px-1 py-1.5 text-center">
                  JP
                </th>
                <th className="w-[17%] border border-[var(--border-subtle)] px-2 py-1.5">Keterangan</th>
                <th className="no-print w-[4%] border border-[var(--border-subtle)] px-1 py-1.5 text-center">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-[11px] text-[var(--text-muted)]">
                    Belum ada baris CP & ATP.
                  </td>
                </tr>
              ) : (
                items.map((item, index) => (
                  <tr key={index} className="align-top hover:bg-[var(--surface-muted)]/70">
                    <td className="border border-[var(--border-subtle)] px-1 py-2 text-center">
                      {index + 1}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2">
                      {item.elemen || '-'}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2">
                      <RichDocContent
                        value={item.capaianPembelajaran}
                        className="doc-rich-table"
                        fallback="-"
                      />
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2 font-medium">
                      <RichDocContent
                        value={item.tujuanPembelajaran}
                        className="doc-rich-table"
                        fallback="-"
                      />
                    </td>
                    <td className="border border-[var(--border-subtle)] px-1 py-2 text-center font-normal">
                      {item.alokasiJp}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2">
                      {item.keterangan || '-'}
                    </td>
                    <td className="no-print border border-[var(--border-subtle)] px-1 py-2 text-center">
                      <TableRowActions
                        label={`Aksi ${extractPlainText(item.tujuanPembelajaran) || `baris ${index + 1}`}`}
                        actions={[
                          {
                            label: 'Lihat',
                            icon: <Eye size={15} aria-hidden="true" />,
                            onSelect: () => setPreviewRow({ index, item }),
                          },
                          {
                            label: 'Edit',
                            icon: <PencilSimple size={15} aria-hidden="true" />,
                            onSelect: () => {
                              base.saveMut.reset();
                              setRowModal({ index, item });
                            },
                          },
                          {
                            label: 'Hapus',
                            danger: true,
                            disabled: base.saveMut.isPending,
                            icon: <Trash size={15} aria-hidden="true" />,
                            onSelect: async () => {
                              const yakin = await confirm({
                                title: 'Hapus baris CP & ATP?',
                                description: `Baris ${index + 1} akan dihapus permanen dari CP & ATP.`,
                              });
                              if (!yakin) return;
                              await deleteRow(index);
                            },
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {items.length > 0 ? (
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

      <AtpRowForm
        row={rowModal}
        isSaving={base.saveMut.isPending}
        saveError={base.saveMut.error?.message}
        onClose={() => setRowModal(null)}
        onSubmit={submitRow}
      />

      <DocPreviewModal
        open={previewRow !== null}
        onClose={() => setPreviewRow(null)}
        title={`Detail CP & ATP — Baris ${(previewRow?.index ?? 0) + 1}`}
        subtitle={`${base.mapel || '-'} · Kelas ${base.kelas || '-'} · ${base.tahun} Semester ${base.semester}`}
        sections={[
          {
            title: 'Uraian CP & ATP',
            fields: [
              { label: 'Capaian Pembelajaran', value: previewRow?.item.capaianPembelajaran, rich: true },
              { label: 'Tujuan Pembelajaran', value: previewRow?.item.tujuanPembelajaran, rich: true },
            ],
          },
        ]}
        onEdit={
          previewRow
            ? () => {
                base.saveMut.reset();
                setRowModal({ index: previewRow.index, item: previewRow.item });
              }
            : undefined
        }
        onPrint={() => window.print()}
      />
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

const KKTP_RICH_KEYS = [
  'tujuanPembelajaran',
  'kriteria',
  'perluBimbingan',
  'cukup',
  'baik',
  'sangatBaik',
] as const;
type KktpRichKey = (typeof KKTP_RICH_KEYS)[number];
const KKTP_RICH_LABELS: Record<KktpRichKey, string> = {
  tujuanPembelajaran: 'Tujuan Pembelajaran',
  kriteria: 'Kriteria Ketercapaian',
  perluBimbingan: 'Perlu Bimbingan',
  cukup: 'Cukup',
  baik: 'Baik',
  sangatBaik: 'Sangat Baik',
};

function KktpRowForm({
  row,
  isSaving,
  saveError,
  onClose,
  onSubmit,
}: {
  row: { index: number | null; item: KktpItem } | null;
  isSaving: boolean;
  saveError?: string;
  onClose: () => void;
  onSubmit: (item: KktpItem) => Promise<void>;
}) {
  const confirm = useConfirm();
  const [item, setItem] = useState<KktpItem>(EMPTY_KKTP_ITEM);
  const [formErr, setFormErr] = useState('');

  useEffect(() => {
    if (row) {
      setItem({ ...row.item });
      setFormErr('');
    }
  }, [row]);

  const isDirty = useMemo(() => {
    if (!row) return false;
    return (
      item.tujuanPembelajaran !== row.item.tujuanPembelajaran ||
      item.kriteria !== row.item.kriteria ||
      item.perluBimbingan !== row.item.perluBimbingan ||
      item.cukup !== row.item.cukup ||
      item.baik !== row.item.baik ||
      item.sangatBaik !== row.item.sangatBaik ||
      item.tindakLanjut !== row.item.tindakLanjut
    );
  }, [row, item]);

  const handleCancel = async () => {
    if (isDirty) {
      const yakin = await confirm({
        title: 'Buang perubahan?',
        description: 'Perubahan pada kriteria KKTP belum disimpan dan akan hilang.',
        confirmLabel: 'Ya, Tutup',
      });
      if (!yakin) return;
    }
    onClose();
  };

  const set = (key: keyof KktpItem, value: string) =>
    setItem((prev) => ({ ...prev, [key]: value }));

  const rich = useRichMultiForm<KktpRichKey>({
    keys: KKTP_RICH_KEYS,
    labels: KKTP_RICH_LABELS,
    getValue: (key) => String(item[key] ?? ''),
    applyValues: (patch) => setItem((prev) => ({ ...prev, ...patch })),
    resetTrigger: row,
  });

  const tpBind = rich.bindField('tujuanPembelajaran');
  const krBind = rich.bindField('kriteria');

  return (
    <ModalDialog
      open={row !== null}
      onClose={onClose}
      size="lg"
      title={row?.index === null ? 'Tambah Kriteria KKTP' : 'Edit Kriteria KKTP'}
    >
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!hasDocContent(item.tujuanPembelajaran)) {
            setFormErr('Tujuan Pembelajaran wajib diisi.');
            tpBind.focus();
            return;
          }
          if (!hasDocContent(item.kriteria)) {
            setFormErr('Kriteria Ketercapaian wajib diisi.');
            krBind.focus();
            return;
          }
          setFormErr('');
          void onSubmit(item);
        }}
        className="space-y-4"
      >
        {formErr || saveError ? (
          <p role="alert" className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
            {formErr || saveError}
          </p>
        ) : null}

        <DocFormatToolbar
          activeFieldId={rich.activeKey ? `kktp-${rich.activeKey}` : undefined}
          activeFieldLabel={rich.activeFieldLabel}
          formatState={rich.formatState}
          onCommand={rich.onCommand}
          onTidyActive={rich.tidyActive}
          onClearActiveFormat={rich.clearActiveFormat}
          onTidyAll={rich.tidyAll}
          feedbackMessage={rich.feedback}
          canUndo={rich.canUndo}
          onUndo={rich.undo}
          compact
          ariaLabel="Alat format tulisan KKTP"
        />

        <div className="form-field">
          <span id="kktp-lbl-tp" onClick={tpBind.focus} className="form-label cursor-pointer">
            Tujuan Pembelajaran *
          </span>
          <DocRichField
            id="kktp-tujuanPembelajaran"
            labelId="kktp-lbl-tp"
            minRows={2}
            value={item.tujuanPembelajaran}
            onChange={(val) => set('tujuanPembelajaran', val)}
            placeholder="Contoh: Peserta didik mampu menjelaskan pengertian ... dengan benar."
            onActivate={tpBind.onActivate}
            onSelectionChange={tpBind.onSelectionChange}
            registerElement={tpBind.registerElement}
          />
        </div>

        <div className="form-field">
          <span id="kktp-lbl-kr" onClick={krBind.focus} className="form-label cursor-pointer">
            Kriteria Ketercapaian *
          </span>
          <DocRichField
            id="kktp-kriteria"
            labelId="kktp-lbl-kr"
            minRows={2}
            value={item.kriteria}
            onChange={(val) => set('kriteria', val)}
            placeholder="Contoh: Menyebutkan dan menjelaskan minimal 3 contoh/ciri ... secara tepat."
            onActivate={krBind.onActivate}
            onSelectionChange={krBind.onSelectionChange}
            registerElement={krBind.registerElement}
          />
        </div>

        <div className="form-section">
          <p className="form-section-title">Rubrik Skala Ketercapaian</p>
          <div className="form-grid-2">
            {KKTP_LEVELS.map((level) => {
              const richKey = level.key as KktpRichKey;
              const bind = rich.bindField(richKey);
              const val = String(item[level.key] ?? '');
              return (
                <div key={level.key} className="form-field">
                  <span
                    id={`kktp-lbl-${level.key}`}
                    onClick={bind.focus}
                    className="form-label cursor-pointer"
                  >
                    {level.label}
                  </span>
                  <DocRichField
                    id={`kktp-${level.key}`}
                    labelId={`kktp-lbl-${level.key}`}
                    minRows={2}
                    value={val}
                    onChange={(nextVal) => set(level.key, nextVal)}
                    placeholder={level.placeholder}
                    onActivate={bind.onActivate}
                    onSelectionChange={bind.onSelectionChange}
                    registerElement={bind.registerElement}
                  />
                </div>
              );
            })}
          </div>
        </div>

        <label className="form-field">
          <span className="form-label">Tindak Lanjut / Keterangan</span>
          <input
            value={item.tindakLanjut}
            onChange={(e) => set('tindakLanjut', e.target.value)}
            placeholder="Contoh: Remedial/perbaikan, pengayaan, atau bimbingan tambahan."
            className="form-control"
          />
        </label>

        <div className="form-actions">
          <button
            type="button"
            onClick={() => void handleCancel()}
            className="min-h-[44px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-[44px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? 'Menyimpan...' : 'Simpan'}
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
  const items = doc?.data?.items ?? [];

  const [rowModal, setRowModal] = useState<{ index: number | null; item: KktpItem } | null>(null);
  const [previewRow, setPreviewRow] = useState<{ index: number; item: KktpItem } | null>(null);
  const { reset: resetKktpSaveMut } = base.saveMut;

  useEffect(() => {
    setRowModal(null);
    setPreviewRow(null);
    resetKktpSaveMut();
  }, [base.tahun, base.semester, base.mapel, base.kelas, resetKktpSaveMut]);

  const docFase = doc?.fase || 'D';

  const submitRow = async (item: KktpItem) => {
    if (!rowModal) return;
    const index = rowModal.index;
    const nextItems =
      index === null ? [...items, item] : items.map((row, i) => (i === index ? item : row));
    try {
      await base.saveMut.mutateAsync({ judul: '', data: { items: nextItems } satisfies KktpData });
      setRowModal(null);
    } catch {
      // Pesan error tampil di modal.
    }
  };

  const deleteRow = async (index: number) => {
    const nextItems = items.filter((_, i) => i !== index);
    try {
      await base.saveMut.mutateAsync({ judul: '', data: { items: nextItems } satisfies KktpData });
    } catch {
      // Pesan error tampil lewat SaveState.
    }
  };

  return (
    <div className="space-y-5">
      {/* Empat kolom rubrik butuh halaman mendatar saat dicetak. */}
      <style>{'@media print { @page { size: A4 landscape; margin: 10mm; } }'}</style>

      <PageHead title="Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)" />

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-center">
        <PerangkatFilters base={base} fase={docFase} />
        <div className="action-row-scroll max-sm:mx-auto">
          <SaveState base={base} />
          <PrintButton />
          <button
            type="button"
            onClick={() => {
              base.saveMut.reset();
              setRowModal({ index: null, item: EMPTY_KKTP_ITEM });
            }}
            disabled={!base.mapel || !base.kelas}
            className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            <span>Tambah Kriteria</span>
          </button>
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
          subtitle={`Fase ${docFase} — ${base.mapel || '-'} Kelas ${base.kelas || '-'} — Tahun Pelajaran ${base.tahun} Semester ${base.semester}`}
        />

        <PerangkatIdentity base={base} fase={docFase} />

        <h2 className="no-print mb-3 text-sm font-semibold">Daftar Kriteria KKTP</h2>

        <div
          tabIndex={0}
          role="region"
          aria-label="Tabel Kriteria KKTP"
          className="table-wrapper rounded-lg border border-[var(--border-subtle)]"
        >
          <table className="perangkat-matrix kktp-table w-full min-w-[980px] border-collapse text-left text-[10px] sm:text-[11.5px] leading-snug">
            <colgroup className="print-colgroup">
              {['3%', '21%', '15%', '13%', '11%', '11%', '13%', '13%', '0%'].map((width, index) => (
                <col key={index} style={{ width }} />
              ))}
            </colgroup>
            <thead className="bg-[var(--surface-muted)] text-[11.5px] font-medium text-[var(--text-muted)]">
              <tr>
                <th className="w-7 border border-[var(--border-subtle)] px-1 py-1.5 text-center">No</th>
                <th className="min-w-[210px] border border-[var(--border-subtle)] px-1.5 py-1.5">
                  Tujuan Pembelajaran
                </th>
                <th className="min-w-[140px] border border-[var(--border-subtle)] px-1.5 py-1.5">
                  Kriteria
                </th>
                {KKTP_LEVELS.map((level) => (
                  <th key={level.key} className="border border-[var(--border-subtle)] px-1.5 py-1.5">
                    {level.label}
                  </th>
                ))}
                <th className="w-24 border border-[var(--border-subtle)] px-1.5 py-1.5">
                  Tindak Lanjut
                </th>
                <th className="no-print w-9 border border-[var(--border-subtle)] px-1 py-1.5 text-center">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-8 text-center text-[11px] text-[var(--text-muted)]">
                    Belum ada kriteria KKTP.
                  </td>
                </tr>
              ) : (
                items.map((item, index) => (
                  <tr key={index} className="align-top hover:bg-[var(--surface-muted)]/70">
                    <td className="border border-[var(--border-subtle)] px-1 py-2 text-center">
                      {index + 1}
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2 font-medium">
                      <RichDocContent
                        value={item.tujuanPembelajaran}
                        className="doc-rich-table"
                        fallback="-"
                      />
                    </td>
                    <td className="border border-[var(--border-subtle)] px-2 py-2">
                      <RichDocContent
                        value={item.kriteria}
                        className="doc-rich-table"
                        fallback="-"
                      />
                    </td>
                    {KKTP_LEVELS.map((level) => (
                      <td key={level.key} className="border border-[var(--border-subtle)] px-2 py-2">
                        <RichDocContent
                          value={String(item[level.key] ?? '')}
                          className="doc-rich-table"
                          fallback="-"
                        />
                      </td>
                    ))}
                    <td className="border border-[var(--border-subtle)] px-2 py-2">
                      {item.tindakLanjut || '-'}
                    </td>
                    <td className="no-print border border-[var(--border-subtle)] px-1 py-2 text-center">
                      <TableRowActions
                        label={`Aksi ${extractPlainText(item.tujuanPembelajaran) || `baris ${index + 1}`}`}
                        actions={[
                          {
                            label: 'Lihat',
                            icon: <Eye size={15} aria-hidden="true" />,
                            onSelect: () => setPreviewRow({ index, item }),
                          },
                          {
                            label: 'Edit',
                            icon: <PencilSimple size={15} aria-hidden="true" />,
                            onSelect: () => {
                              base.saveMut.reset();
                              setRowModal({ index, item });
                            },
                          },
                          {
                            label: 'Hapus',
                            danger: true,
                            disabled: base.saveMut.isPending,
                            icon: <Trash size={15} aria-hidden="true" />,
                            onSelect: async () => {
                              const yakin = await confirm({
                                title: 'Hapus kriteria KKTP?',
                                description: `Baris ${index + 1} akan dihapus permanen dari KKTP.`,
                              });
                              if (!yakin) return;
                              await deleteRow(index);
                            },
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PrintSignature profil={base.profil} user={user} />
      </section>

      <KktpRowForm
        row={rowModal}
        isSaving={base.saveMut.isPending}
        saveError={base.saveMut.error?.message}
        onClose={() => setRowModal(null)}
        onSubmit={submitRow}
      />

      <DocPreviewModal
        open={previewRow !== null}
        onClose={() => setPreviewRow(null)}
        title={`Detail Kriteria KKTP — Baris ${(previewRow?.index ?? 0) + 1}`}
        subtitle={`${base.mapel || '-'} · Kelas ${base.kelas || '-'} · ${base.tahun} Semester ${base.semester}`}
        sections={[
          {
            title: 'Tujuan & Kriteria',
            fields: [
              { label: 'Tujuan Pembelajaran', value: previewRow?.item.tujuanPembelajaran, rich: true },
              { label: 'Kriteria Ketercapaian', value: previewRow?.item.kriteria, rich: true },
            ],
          },
          {
            title: 'Rubrik Skala Ketercapaian',
            fields: KKTP_LEVELS.map((level) => ({
              label: level.label,
              value: previewRow ? String(previewRow.item[level.key] ?? '') : '',
              rich: true,
            })),
          },
        ]}
        onEdit={
          previewRow
            ? () => {
                base.saveMut.reset();
                setRowModal({ index: previewRow.index, item: previewRow.item });
              }
            : undefined
        }
        onPrint={() => window.print()}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modul Ajar                                                          */
/* ------------------------------------------------------------------ */

type ModulEditor = { id: number | null; judul: string; fase: string; data: ModulAjarData };
type ModulTabKey = 'umum' | 'inti' | 'lampiran' | 'semua';

function buildModulPreviewSections(data: ModulAjarData) {
  return [
    {
      title: 'I. INFORMASI UMUM',
      fields: [
        { label: 'Kompetensi Awal', value: data.kompetensiAwal, rich: true },
        { label: 'Profil Pelajar Pancasila / KBC', value: data.profilPelajar, rich: true },
        { label: 'Sarana dan Prasarana', value: data.saranaPrasarana, rich: true },
        { label: 'Target Peserta Didik', value: data.targetPesertaDidik, rich: true },
        { label: 'Model dan Pendekatan Pembelajaran', value: data.modelPembelajaran, rich: true },
      ],
    },
    {
      title: 'II. KOMPONEN INTI',
      fields: [
        { label: 'Tujuan Pembelajaran', value: data.tujuanPembelajaran, rich: true },
        { label: 'Pemahaman Bermakna', value: data.pemahamanBermakna, rich: true },
        { label: 'Pertanyaan Pemantik', value: data.pertanyaanPemantik, rich: true },
        { label: '1. Kegiatan Pendahuluan', value: data.kegiatanPendahuluan, rich: true },
        { label: '2. Kegiatan Inti', value: data.kegiatanInti, rich: true },
        { label: '3. Kegiatan Penutup', value: data.kegiatanPenutup, rich: true },
        { label: 'Asesmen', value: data.asesmen, rich: true },
        { label: 'Pengayaan', value: data.pengayaan, rich: true },
        { label: 'Remedial', value: data.remedial, rich: true },
        { label: 'Refleksi Guru dan Peserta Didik', value: data.refleksi, rich: true },
      ],
    },
    {
      title: 'III. LAMPIRAN',
      fields: [
        { label: 'Lembar Kerja Peserta Didik (LKPD)', value: data.lampiranLkpd, rich: true },
        { label: 'Bahan Bacaan / Materi Ajar', value: data.lampiranBahan, rich: true },
        { label: 'Glosarium', value: data.glosarium, rich: true },
        { label: 'Daftar Pustaka', value: data.daftarPustaka, rich: true },
      ],
    },
  ];
}

const MODUL_EDITOR_TABS: {
  key: Exclude<ModulTabKey, 'semua'>;
  shortLabel: string;
  sectionIndex: number;
  skipKeys?: readonly (keyof ModulAjarData)[];
}[] = [
  {
    key: 'umum',
    shortLabel: 'A. Informasi Umum',
    sectionIndex: 0,
    skipKeys: ['alokasiWaktu', 'jumlahPertemuan'],
  },
  {
    key: 'inti',
    shortLabel: 'B. Komponen Inti',
    sectionIndex: 1,
  },
  {
    key: 'lampiran',
    shortLabel: 'C. Lampiran',
    sectionIndex: 2,
  },
];

const MODUL_RICH_KEYS: readonly (keyof ModulAjarData)[] = MODUL_SECTIONS.flatMap((section) =>
  section.fields
    .map((f) => f.key)
    .filter((key) => key !== 'alokasiWaktu' && key !== 'jumlahPertemuan'),
);

const MODUL_FIELD_LABELS = new Map<keyof ModulAjarData, string>(
  MODUL_SECTIONS.flatMap((section) => section.fields.map((f) => [f.key, f.label] as const)),
);

export function ModulAjarView({ user }: { user: UserSession }) {
  const base = usePerangkatBase('modul', user);
  const confirm = useConfirm();
  const docs = base.items as PerangkatDokumen<ModulAjarData>[];

  const profilGuruQuery = useQuery({
    queryKey: ['profil-guru'],
    queryFn: () => (api.getGuruProfil ? api.getGuruProfil() : Promise.resolve(null)),
    staleTime: 5 * 60 * 1000,
  });

  const [editor, setEditor] = useState<ModulEditor | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<ModulEditor | null>(null);
  const [previewDoc, setPreviewDoc] = useState<PerangkatDokumen<ModulAjarData> | null>(null);
  const [previewDraft, setPreviewDraft] = useState(false);
  const [printDoc, setPrintDoc] = useState<PerangkatDokumen<ModulAjarData> | null>(null);
  const [activeTab, setActiveTab] = useState<ModulTabKey>('umum');

  useEffect(() => {
    if (!printDoc || profilGuruQuery.isLoading) return;
    const timer = window.setTimeout(() => {
      window.print();
      setPrintDoc(null);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [printDoc, profilGuruQuery.isLoading]);
  const [formErr, setFormErr] = useState('');
  const [activeFieldKey, setActiveFieldKey] = useState<keyof ModulAjarData | null>(null);
  const [formatState, setFormatState] = useState<DocFormatState>(DEFAULT_FORMAT_STATE);
  const [undoSnapshot, setUndoSnapshot] = useState<ModulAjarData | null>(null);
  const [tidyFeedback, setTidyFeedback] = useState('');
  const fieldRefs = useRef<Partial<Record<keyof ModulAjarData, HTMLElement | null>>>({});
  const { reset: resetSaveMutation } = base.saveMut;

  const resetFormatUi = useCallback(() => {
    setActiveFieldKey(null);
    setFormatState(DEFAULT_FORMAT_STATE);
    setUndoSnapshot(null);
    setTidyFeedback('');
  }, []);

  // Ganti filter = dokumen lain; jangan biarkan draft lama terbawa.
  useEffect(() => {
    setEditor(null);
    setSavedSnapshot(null);
    setPreviewDoc(null);
    setPreviewDraft(false);
    setActiveTab('umum');
    setFormErr('');
    resetSaveMutation();
    resetFormatUi();
  }, [base.tahun, base.semester, base.mapel, base.kelas, resetSaveMutation, resetFormatUi]);

  // Sinkronkan status tombol toolbar (B/I/U/Daftar/Rata) saat kursor/seleksi bergerak.
  useEffect(() => {
    if (!activeFieldKey) return;
    const handleSelChange = () => {
      const el = fieldRefs.current[activeFieldKey] ?? null;
      if (el && document.activeElement === el) {
        setFormatState(queryEditorFormatState(el));
      }
    };
    document.addEventListener('selectionchange', handleSelChange);
    return () => document.removeEventListener('selectionchange', handleSelChange);
  }, [activeFieldKey]);

  const isDirty = useMemo(() => {
    if (!editor || !savedSnapshot) return false;
    if (editor.judul !== savedSnapshot.judul) return true;
    return (Object.keys(EMPTY_MODUL) as (keyof ModulAjarData)[]).some(
      (key) => (editor.data[key] ?? '') !== (savedSnapshot.data[key] ?? ''),
    );
  }, [editor, savedSnapshot]);

  const openNew = () => {
    setFormErr('');
    setPreviewDraft(false);
    setActiveTab('umum');
    base.saveMut.reset();
    resetFormatUi();
    const fresh: ModulEditor = { id: null, judul: '', fase: 'D', data: { ...EMPTY_MODUL } };
    setEditor(fresh);
    setSavedSnapshot({ ...fresh, data: { ...fresh.data } });
  };

  const openEdit = (doc: PerangkatDokumen<ModulAjarData>) => {
    setFormErr('');
    setPreviewDraft(false);
    setActiveTab('umum');
    base.saveMut.reset();
    resetFormatUi();
    const loaded: ModulEditor = {
      id: doc.id,
      judul: doc.judul,
      fase: doc.fase || 'D',
      data: { ...EMPTY_MODUL, ...(doc.data ?? {}) },
    };
    setEditor(loaded);
    setSavedSnapshot({ ...loaded, data: { ...loaded.data } });
  };

  const handleResetEditor = useCallback(() => {
    if (!savedSnapshot) return;
    setEditor({
      ...savedSnapshot,
      data: { ...savedSnapshot.data },
    });
    setFormErr('');
    resetFormatUi();
  }, [savedSnapshot, resetFormatUi]);

  const handleBackToList = async () => {
    if (isDirty) {
      const yakin = await confirm({
        title: 'Keluar tanpa menyimpan?',
        description: 'Perubahan pada modul ajar belum disimpan dan akan hilang bila Anda keluar.',
        confirmLabel: 'Keluar',
      });
      if (!yakin) return;
    }
    setEditor(null);
    setSavedSnapshot(null);
    setPreviewDraft(false);
    setFormErr('');
    base.saveMut.reset();
    resetFormatUi();
  };

  const setField = useCallback(
    (key: keyof ModulAjarData, value: string) =>
      setEditor((prev) => (prev ? { ...prev, data: { ...prev.data, [key]: value } } : prev)),
    [],
  );

  const handleToolbarCommand = useCallback(
    (cmd: DocCommand) => {
      if (!activeFieldKey) return;
      const el = fieldRefs.current[activeFieldKey];
      if (!el) return;

      applyEditorCommand(el, cmd);
      const nextHtml = normalizeDocHtml(el.innerHTML);
      setField(activeFieldKey, nextHtml);
      setFormatState(queryEditorFormatState(el));
    },
    [activeFieldKey, setField],
  );

  const handleTidyField = useCallback((key: keyof ModulAjarData) => {
    setEditor((prev) => {
      if (!prev) return prev;
      const before = prev.data[key] ?? '';
      const after = tidyDocContent(before);
      const label = MODUL_FIELD_LABELS.get(key) ?? String(key);
      if (!hasDocContent(before)) {
        setTidyFeedback(`Kolom "${label}" masih kosong.`);
        return prev;
      }
      if (after === before) {
        setTidyFeedback(`Tulisan pada "${label}" sudah rapi.`);
        return prev;
      }
      setUndoSnapshot({ ...prev.data });
      setTidyFeedback(`Tulisan pada "${label}" berhasil dirapikan.`);
      return { ...prev, data: { ...prev.data, [key]: after } };
    });
  }, []);

  const handleClearFieldFormat = useCallback(() => {
    if (!activeFieldKey) return;
    setEditor((prev) => {
      if (!prev) return prev;
      const before = prev.data[activeFieldKey] ?? '';
      const label = MODUL_FIELD_LABELS.get(activeFieldKey) ?? String(activeFieldKey);
      if (!hasDocContent(before)) {
        setTidyFeedback(`Kolom "${label}" masih kosong.`);
        return prev;
      }
      const cleaned = stripFormattingKeepStructure(before);
      setUndoSnapshot({ ...prev.data });
      setTidyFeedback(`Format pada "${label}" dibersihkan (struktur paragraf & daftar dipertahankan).`);
      return { ...prev, data: { ...prev.data, [activeFieldKey]: cleaned } };
    });
  }, [activeFieldKey]);

  const handleTidyAll = useCallback(() => {
    setEditor((prev) => {
      if (!prev) return prev;
      let changedCount = 0;
      const nextData: ModulAjarData = { ...prev.data };

      for (const key of MODUL_RICH_KEYS) {
        const before = prev.data[key] ?? '';
        if (!hasDocContent(before)) continue;
        const after = tidyDocContent(before);
        if (after !== before) {
          nextData[key] = after;
          changedCount += 1;
        }
      }

      if (changedCount === 0) {
        setTidyFeedback('Seluruh isi modul ajar sudah rapi.');
        return prev;
      }

      setUndoSnapshot({ ...prev.data });
      setTidyFeedback(
        `${changedCount} kolom isi modul ajar berhasil dirapikan otomatis. Jangan lupa simpan modul.`,
      );
      return { ...prev, data: nextData };
    });
  }, []);

  const handleUndoTidy = useCallback(() => {
    if (!undoSnapshot) return;
    setEditor((prev) => (prev ? { ...prev, data: { ...undoSnapshot } } : prev));
    setUndoSnapshot(null);
    setTidyFeedback('Perapihan otomatis dibatalkan.');
  }, [undoSnapshot]);

  const switchTab = useCallback((tab: ModulTabKey) => {
    setActiveTab(tab);
    setActiveFieldKey(null);
    setFormatState(DEFAULT_FORMAT_STATE);
  }, []);

  const handleSave = async () => {
    if (!editor) return;
    const judul = editor.judul.trim();
    if (!judul) {
      setFormErr('Topik / judul modul wajib diisi.');
      const judulInput = document.getElementById('modul-judul');
      judulInput?.focus();
      judulInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setFormErr('');
    try {
      const result = await base.saveMut.mutateAsync({
        id: editor.id,
        judul,
        data: editor.data,
      });
      const updated: ModulEditor = {
        id: result.id,
        judul,
        fase: editor.fase,
        data: { ...editor.data },
      };
      setEditor(updated);
      setSavedSnapshot({ ...updated, data: { ...updated.data } });
    } catch {
      // Pesan error sudah ditampilkan dari state mutasi.
    }
  };

  if (editor) {
    const visibleTabs =
      activeTab === 'semua'
        ? MODUL_EDITOR_TABS
        : MODUL_EDITOR_TABS.filter((t) => t.key === activeTab);
    const activeTabIdx = MODUL_EDITOR_TABS.findIndex((t) => t.key === activeTab);

    const countFilled = (tab: (typeof MODUL_EDITOR_TABS)[number]) => {
      const fields = MODUL_SECTIONS[tab.sectionIndex].fields.filter(
        (f) => !tab.skipKeys?.includes(f.key),
      );
      const filled = fields.filter((f) => hasDocContent(editor.data[f.key])).length;
      return { filled, total: fields.length };
    };

    const activeFieldId = activeFieldKey ? `modul-${activeFieldKey}` : undefined;
    const activeFieldLabel = activeFieldKey ? MODUL_FIELD_LABELS.get(activeFieldKey) : undefined;

    return (
      <div className="space-y-4 pb-6">
        <div className="no-print mx-auto flex max-w-[920px] flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void handleBackToList()}
            className="btn-action inline-flex min-h-[44px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Daftar Modul</span>
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewDraft(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-sm font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              <Eye size={16} aria-hidden="true" />
              <span>Pratinjau</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!profilGuruQuery.isLoading) window.print();
              }}
              disabled={profilGuruQuery.isLoading}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-sm font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] disabled:opacity-60 cursor-pointer"
            >
              <Printer size={16} aria-hidden="true" />
              <span>Cetak</span>
            </button>
          </div>
        </div>

        {formErr ? (
          <p role="alert" className="no-print mx-auto max-w-[920px] rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]">
            {formErr}
          </p>
        ) : null}

        <section className="mx-auto max-w-[920px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] sm:p-7 print:max-w-none print:rounded-none print:border-0 print:bg-transparent print:p-0 print:shadow-none">
          <div className="no-print">
            <PerangkatIdentity base={base} fase={editor.fase} />
          </div>

          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void handleSave();
            }}
            className="no-print space-y-5"
          >
            {/* Kepala Lembar Dokumen: Topik, Alokasi Waktu, Jumlah Pertemuan */}
            <div className="space-y-4 border-b border-[var(--border-subtle)] pb-5">
              <div className="form-field">
                <label htmlFor="modul-judul" className="form-label">
                  Topik / Judul Modul *
                </label>
                <input
                  id="modul-judul"
                  required
                  value={editor.judul}
                  onChange={(e) => setEditor({ ...editor, judul: e.target.value })}
                  placeholder="Contoh: Bab 1: Al-Qur'an dan Hadis Pedoman Hidupku"
                  className="form-control form-control-surface text-[0.95rem] font-medium"
                />
              </div>

              <div className="form-grid-2">
                <div className="form-field">
                  <label htmlFor="modul-alokasiWaktu" className="form-label">
                    Alokasi Waktu
                  </label>
                  <input
                    id="modul-alokasiWaktu"
                    type="text"
                    value={editor.data.alokasiWaktu ?? ''}
                    onChange={(e) => setField('alokasiWaktu', e.target.value)}
                    placeholder="Contoh: 12 JP (6 x 2 JP x 40 menit)"
                    className="form-control form-control-surface"
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="modul-jumlahPertemuan" className="form-label">
                    Jumlah Pertemuan
                  </label>
                  <input
                    id="modul-jumlahPertemuan"
                    type="text"
                    value={editor.data.jumlahPertemuan ?? ''}
                    onChange={(e) => setField('jumlahPertemuan', e.target.value)}
                    placeholder="Contoh: 6 kali pertemuan"
                    className="form-control form-control-surface"
                  />
                </div>
              </div>
            </div>

            {/* Navigasi Tab Bagian Dokumen */}
            <div
              role="tablist"
              aria-label="Bagian Modul Ajar"
              className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] pb-3"
            >
              {MODUL_EDITOR_TABS.map((tab) => {
                const active = activeTab === tab.key;
                const { filled, total } = countFilled(tab);
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchTab(tab.key)}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                      active
                        ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text)]'
                    }`}
                  >
                    <span>{tab.shortLabel}</span>
                    <span className="text-[11px] font-medium opacity-75">
                      {filled}/{total}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'semua'}
                onClick={() => switchTab('semua')}
                className={`inline-flex min-h-[40px] items-center rounded-xl px-3.5 text-xs font-semibold transition-colors cursor-pointer sm:ml-auto sm:text-sm ${
                  activeTab === 'semua'
                    ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text)]'
                }`}
              >
                Semua Bagian
              </button>
            </div>

            {/* Toolbar Format & Perapihan Tulisan */}
            <DocFormatToolbar
              activeFieldId={activeFieldId}
              activeFieldLabel={activeFieldLabel}
              formatState={formatState}
              onCommand={handleToolbarCommand}
              onTidyActive={() => {
                if (activeFieldKey) handleTidyField(activeFieldKey);
              }}
              onClearActiveFormat={handleClearFieldFormat}
              onTidyAll={handleTidyAll}
              feedbackMessage={tidyFeedback}
              canUndo={undoSnapshot !== null}
              onUndo={handleUndoTidy}
            />

            {/* Lembar Isi 1 Kolom Mengalir Gaya Dokumen */}
            <div className="space-y-7">
              {visibleTabs.map((tab) => {
                const section = MODUL_SECTIONS[tab.sectionIndex];
                const fields = section.fields.filter((f) => !tab.skipKeys?.includes(f.key));

                return (
                  <fieldset key={section.title} className="min-w-0 space-y-5">
                    <legend className="mb-1 w-full border-b border-[var(--border-subtle)] pb-2 text-sm font-bold tracking-wide text-[var(--text)] uppercase">
                      {section.title}
                    </legend>

                    {fields.map((field, idx) => {
                      const inputId = `modul-${field.key}`;
                      const labelId = `modul-label-${field.key}`;
                      return (
                        <div key={field.key} className="form-field">
                          <span
                            id={labelId}
                            onClick={() => fieldRefs.current[field.key]?.focus()}
                            className="form-label cursor-pointer"
                          >
                            {idx + 1}. {field.label}
                          </span>
                          <DocRichField
                            id={inputId}
                            labelId={labelId}
                            minRows={field.rows ?? 3}
                            value={editor.data[field.key] ?? ''}
                            placeholder={field.placeholder}
                            onChange={(html) => setField(field.key, html)}
                            onActivate={(el) => {
                              setActiveFieldKey(field.key);
                              setFormatState(queryEditorFormatState(el));
                            }}
                            onSelectionChange={(el) => {
                              setActiveFieldKey(field.key);
                              setFormatState(queryEditorFormatState(el));
                            }}
                            registerElement={(el) => {
                              fieldRefs.current[field.key] = el;
                            }}
                          />
                        </div>
                      );
                    })}
                  </fieldset>
                );
              })}
            </div>
          </form>

          <ModulAjarPrintDocument
            profil={base.profil}
            user={user}
            judul={editor.judul}
            mapel={base.mapel}
            kelas={base.kelas}
            fase={editor.fase}
            tahun={base.tahun}
            semester={base.semester}
            data={editor.data}
          />
        </section>

        {/* Bar Navigasi & Simpan Menempel di Bawah */}
        <div className="no-print sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-[920px] flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)]/95 px-4 py-2.5 shadow-[var(--shadow)] backdrop-blur-sm lg:bottom-3">
          <div className="flex items-center gap-2">
            {activeTabIdx > 0 ? (
              <button
                type="button"
                onClick={() => {
                  switchTab(MODUL_EDITOR_TABS[activeTabIdx - 1].key);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer sm:text-sm"
              >
                ← Bagian Sebelumnya
              </button>
            ) : null}
            {activeTabIdx >= 0 && activeTabIdx < MODUL_EDITOR_TABS.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  switchTab(MODUL_EDITOR_TABS[activeTabIdx + 1].key);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer sm:text-sm"
              >
                Bagian Berikutnya →
              </button>
            ) : null}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <SaveState base={base} dirty={isDirty} onReset={handleResetEditor} extraError={formErr} />
            <SaveButton
              onClick={() => void handleSave()}
              disabled={base.saveMut.isPending || !base.mapel || !base.kelas}
              label="Simpan"
              alwaysShowLabel
            />
          </div>
        </div>

        <DocPreviewModal
          open={previewDraft}
          onClose={() => setPreviewDraft(false)}
          title={editor.judul.trim() || 'Pratinjau Draf Modul Ajar'}
          subtitle={`${base.mapel || '-'} · Kelas ${base.kelas || '-'} · Fase ${editor.fase} · ${base.tahun} Semester ${base.semester}`}
          sections={buildModulPreviewSections(editor.data)}
          onPrint={() => {
            if (!profilGuruQuery.isLoading) window.print();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHead title="Modul Ajar" />

      <div className="no-print flex flex-wrap items-center justify-between gap-2 max-sm:flex-col max-sm:items-center">
        <PerangkatFilters base={base} />
        <button
          type="button"
          onClick={openNew}
          disabled={!base.mapel || !base.kelas}
          className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
        >
          <Plus size={16} weight="bold" aria-hidden="true" />
          <span>Buat Modul Ajar</span>
        </button>
      </div>

      {base.error ? (
        <p className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]">
          {base.error.message}
        </p>
      ) : null}

      <section className="no-print rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] sm:p-5">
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
                  <th className="w-36 border border-[var(--border-subtle)] px-2 py-2 text-center whitespace-nowrap">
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
                {docs.map((doc, index) => {
                  const filledRichCount = MODUL_RICH_KEYS.filter((k) =>
                    hasDocContent(doc.data?.[k]),
                  ).length;
                  return (
                    <tr key={doc.id} className="align-top hover:bg-[var(--surface-muted)]/70">
                      <td className="border border-[var(--border-subtle)] px-1 py-2 text-center">
                        {index + 1}
                      </td>
                      <td className="border border-[var(--border-subtle)] px-2 py-2">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="text-left font-medium text-[var(--text)] hover:text-[var(--primary)] hover:underline cursor-pointer"
                        >
                          {doc.judul || '-'}
                        </button>
                        <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                          {filledRichCount}/{MODUL_RICH_KEYS.length} komponen terisi
                        </p>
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
                              label: 'Lihat',
                              icon: <Eye size={15} aria-hidden="true" />,
                              onSelect: () => setPreviewDoc(doc),
                            },
                            {
                              label: 'Edit',
                              icon: <PencilSimple size={15} aria-hidden="true" />,
                              onSelect: () => openEdit(doc),
                            },
                            {
                              label: 'Cetak',
                              icon: <Printer size={15} aria-hidden="true" />,
                              onSelect: () => setPrintDoc(doc),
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
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {printDoc ? (
        <ModulAjarPrintDocument
          profil={base.profil}
          user={user}
          judul={printDoc.judul}
          mapel={base.mapel}
          kelas={base.kelas}
          fase={printDoc.fase || 'D'}
          tahun={base.tahun}
          semester={base.semester}
          data={printDoc.data ?? EMPTY_MODUL}
        />
      ) : null}

      <DocPreviewModal
        open={previewDoc !== null}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.judul || 'Pratinjau Modul Ajar'}
        subtitle={`${base.mapel || '-'} · Kelas ${base.kelas || '-'} · Fase ${previewDoc?.fase || 'D'} · ${base.tahun} Semester ${base.semester}`}
        sections={previewDoc ? buildModulPreviewSections(previewDoc.data ?? EMPTY_MODUL) : []}
        onEdit={previewDoc ? () => openEdit(previewDoc) : undefined}
        onPrint={previewDoc ? () => setPrintDoc(previewDoc) : undefined}
      />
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

