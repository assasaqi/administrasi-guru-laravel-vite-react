import {
  NILAI_KATEGORI_OPTIONS,
  SEMESTER_OPTIONS,
  type NilaiSaveInput,
  type NilaiStudentRow,
  type NilaiSummaryItem,
  type UserSession,
} from '@madrasah/shared';
import {
  Check,
  CircleNotch,
  FileXls,
  PencilSimple,
  Plus,
  Printer,
  Trash,
} from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { downloadCsv } from '../lib/csv';
import { useJadwalGuru, useKelasOptions, useLembagaProfil, withCurrentOption } from '../lib/useLembagaData';
import { useConfirm } from './ConfirmDialog';
import { DatePickerInput } from './DatePickerInput';
import { ModalDialog } from './ModalDialog';
import { DocIdentity } from './PelaksanaanShared';
import { PrintKop, PrintSignature } from './PerangkatShared';

export type PenilaianNilaiMode = 'daftar_nilai' | 'analisis_penilaian' | 'remedial_pengayaan';

interface EditableScoreRow extends NilaiStudentRow {
  remedialInput: string;
}

function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function effectiveScore(nilai: number, remedialInput: string): number {
  const rem = remedialInput.trim() === '' ? null : Number(remedialInput);
  if (rem === null || Number.isNaN(rem)) return nilai;
  return Math.max(nilai, Math.max(0, Math.min(100, Math.round(rem))));
}

function toEditableRows(items: NilaiStudentRow[]): EditableScoreRow[] {
  return items.map((row) => ({
    ...row,
    remedialInput: row.remedial !== null ? String(row.remedial) : '',
  }));
}

export function PenilaianNilaiView({
  mode,
  user,
}: {
  mode: PenilaianNilaiMode;
  user: UserSession;
}) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { profil, tahunPelajaranAktif, semesterAktif, tahunOptions } = useLembagaProfil();
  const kelasOptions = useKelasOptions();
  const {
    mapelOptions: mapelChoices,
    kelasOptionsFor,
    defaultMapelFor,
    isLoading: isJadwalLoading,
  } = useJadwalGuru(user);

  const [filterKelas, setFilterKelas] = useState('');
  const [filterSemester, setFilterSemester] = useState('');
  const [subMode, setSubMode] = useState<'input' | 'rekap'>('input');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [scoreRows, setScoreRows] = useState<EditableScoreRow[]>([]);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingHeaderId, setEditingHeaderId] = useState<number | null>(null);
  const [formState, setFormState] = useState({
    tahunPelajaran: tahunPelajaranAktif,
    semester: semesterAktif as 'Ganjil' | 'Genap',
    mapel: '',
    kelas: '',
    judul: '',
    kategori: NILAI_KATEGORI_OPTIONS[0] as string,
    kkm: 75,
    tanggal: todayIso(),
    keterangan: '',
  });

  const modalKelasOptions = useMemo(
    () =>
      withCurrentOption(
        formState.mapel ? kelasOptionsFor(formState.mapel) : [],
        formState.kelas,
      ),
    [formState.mapel, formState.kelas, kelasOptionsFor],
  );

  const listQuery = useQuery({
    queryKey: ['nilai', 'list', filterKelas, filterSemester],
    queryFn: () =>
      api.listNilai({
        kelas: filterKelas || undefined,
        semester: filterSemester || undefined,
      }),
  });

  const assessments = listQuery.data?.items ?? [];
  const effectiveSelectedId = useMemo(() => {
    if (selectedId && assessments.some((a) => a.id === selectedId)) {
      return selectedId;
    }
    return assessments[0]?.id ?? null;
  }, [selectedId, assessments]);

  const detailQuery = useQuery({
    queryKey: ['nilai', 'detail', effectiveSelectedId],
    queryFn: () => api.getNilaiDetail(effectiveSelectedId!),
    enabled: effectiveSelectedId !== null && (mode !== 'daftar_nilai' || subMode === 'input'),
  });

  const rekapQuery = useQuery({
    queryKey: ['nilai', 'rekap', filterKelas, filterSemester],
    queryFn: () =>
      api.rekapNilai({
        kelas: filterKelas || undefined,
        semester: filterSemester || undefined,
      }),
    enabled: mode === 'daftar_nilai' && subMode === 'rekap',
  });

  useEffect(() => {
    if (detailQuery.data?.items) {
      setScoreRows(toEditableRows(detailQuery.data.items));
    } else if (effectiveSelectedId === null) {
      setScoreRows([]);
    }
  }, [detailQuery.data?.items, effectiveSelectedId]);

  const createMut = useMutation({
    mutationFn: (payload: NilaiSaveInput) => api.createNilai(payload),
    onSuccess: (res) => {
      setModalOpen(false);
      setEditingHeaderId(null);
      setSelectedId(res.id);
      setNotice({ type: 'ok', text: res.message });
      void qc.invalidateQueries({ queryKey: ['nilai'] });
    },
    onError: (err) => {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuat daftar nilai.',
      });
    },
  });

  const updateMut = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: NilaiSaveInput }) =>
      api.updateNilai(id, payload),
    onSuccess: (res) => {
      setModalOpen(false);
      setEditingHeaderId(null);
      setNotice({ type: 'ok', text: res.message });
      void qc.invalidateQueries({ queryKey: ['nilai'] });
    },
    onError: (err) => {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan perubahan nilai.',
      });
    },
  });

  const delMut = useMutation({
    mutationFn: (id: number) => api.deleteNilai(id),
    onSuccess: () => {
      setNotice({ type: 'ok', text: 'Daftar nilai berhasil dihapus.' });
      setSelectedId(null);
      void qc.invalidateQueries({ queryKey: ['nilai'] });
    },
  });

  const openCreateModal = () => {
    setEditingHeaderId(null);
    setNotice(null);
    const mapelAwal = defaultMapelFor(user.mapel);
    setFormState({
      tahunPelajaran: tahunPelajaranAktif,
      semester: semesterAktif,
      mapel: mapelAwal,
      kelas: filterKelas || kelasOptionsFor(mapelAwal)[0] || '',
      judul: '',
      kategori: NILAI_KATEGORI_OPTIONS[0],
      kkm: 75,
      tanggal: todayIso(),
      keterangan: '',
    });
    setModalOpen(true);
  };

  const openEditHeaderModal = (item: NilaiSummaryItem) => {
    setEditingHeaderId(item.id);
    setNotice(null);
    setFormState({
      tahunPelajaran: item.tahunPelajaran,
      semester: item.semester === 'Genap' ? 'Genap' : 'Ganjil',
      mapel: item.mapel,
      kelas: item.kelas,
      judul: item.judul,
      kategori: item.kategori,
      kkm: item.kkm,
      tanggal: item.tanggal || todayIso(),
      keterangan: item.keterangan || '',
    });
    setModalOpen(true);
  };

  const handleSaveModal = (e: FormEvent) => {
    e.preventDefault();
    if (!formState.judul.trim() || formState.judul.trim().length < 2) {
      setNotice({ type: 'err', text: 'Judul penilaian wajib diisi minimal 2 karakter.' });
      return;
    }

    const payload: NilaiSaveInput = {
      tahunPelajaran: formState.tahunPelajaran,
      semester: formState.semester,
      mapel: formState.mapel,
      kelas: formState.kelas,
      judul: formState.judul.trim(),
      kategori: formState.kategori,
      kkm: Number(formState.kkm) || 0,
      tanggal: formState.tanggal,
      keterangan: formState.keterangan.trim(),
    };

    if (editingHeaderId !== null) {
      updateMut.mutate({ id: editingHeaderId, payload });
    } else {
      createMut.mutate(payload);
    }
  };

  const activeAssessment = detailQuery.data?.assessment ?? null;
  const kkm = activeAssessment?.kkm ?? 75;

  const handleSaveScores = () => {
    if (!activeAssessment) return;
    setNotice(null);
    updateMut.mutate({
      id: activeAssessment.id,
      payload: {
        tahunPelajaran: activeAssessment.tahunPelajaran,
        semester: activeAssessment.semester === 'Genap' ? 'Genap' : 'Ganjil',
        mapel: activeAssessment.mapel,
        kelas: activeAssessment.kelas,
        judul: activeAssessment.judul,
        kategori: activeAssessment.kategori,
        kkm: activeAssessment.kkm,
        tanggal: activeAssessment.tanggal,
        keterangan: activeAssessment.keterangan,
        items: scoreRows.map((row) => {
          const remStr = row.remedialInput.trim();
          const remNum = remStr === '' ? null : Math.max(0, Math.min(100, Math.round(Number(remStr))));
          return {
            siswaId: row.siswaId,
            nis: row.nis || '-',
            namaSiswa: row.namaSiswa,
            nilai: Math.max(0, Math.min(100, Math.round(Number(row.nilai) || 0))),
            remedial: remNum !== null && !Number.isNaN(remNum) ? remNum : null,
            pengayaan: row.pengayaan,
            catatan: row.catatan,
          };
        }),
      },
    });
  };

  const updateRowField = (
    idx: number,
    patch: Partial<Pick<EditableScoreRow, 'nilai' | 'remedialInput' | 'pengayaan' | 'catatan'>>,
  ) => {
    setScoreRows((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const analytics = useMemo(() => {
    if (scoreRows.length === 0) {
      return {
        total: 0,
        rataRata: 0,
        tertinggi: 0,
        terendah: 0,
        tuntasCount: 0,
        belumTuntasCount: 0,
        persentaseTuntas: 0,
        brackets: [
          { label: '< 60', count: 0 },
          { label: '60 – 69', count: 0 },
          { label: `70 – ${Math.max(70, kkm - 1)}`, count: 0 },
          { label: `${kkm} – 85`, count: 0 },
          { label: '86 – 100', count: 0 },
        ],
      };
    }

    const finals = scoreRows.map((r) => effectiveScore(r.nilai, r.remedialInput));
    const sum = finals.reduce((acc, v) => acc + v, 0);
    const tuntasCount = finals.filter((v) => v >= kkm).length;
    const b1 = finals.filter((v) => v < 60).length;
    const b2 = finals.filter((v) => v >= 60 && v <= 69).length;
    const b3 = finals.filter((v) => v >= 70 && v < kkm).length;
    const b4 = finals.filter((v) => v >= kkm && v <= 85).length;
    const b5 = finals.filter((v) => v >= 86).length;

    return {
      total: scoreRows.length,
      rataRata: Math.round((sum / scoreRows.length) * 10) / 10,
      tertinggi: Math.max(...finals),
      terendah: Math.min(...finals),
      tuntasCount,
      belumTuntasCount: scoreRows.length - tuntasCount,
      persentaseTuntas: Math.round((tuntasCount / scoreRows.length) * 100),
      brackets: [
        { label: '< 60 (Perlu Bimbingan)', count: b1 },
        { label: '60 – 69 (Cukup)', count: b2 },
        { label: `70 – ${Math.max(70, kkm - 1)} (Mendekati KKM)`, count: b3 },
        { label: `${kkm} – 85 (Tuntas Baik)`, count: b4 },
        { label: '86 – 100 (Sangat Baik)', count: b5 },
      ],
    };
  }, [scoreRows, kkm]);

  const sortedForAnalysis = useMemo(
    () =>
      scoreRows.toSorted(
        (a, b) => effectiveScore(a.nilai, a.remedialInput) - effectiveScore(b.nilai, b.remedialInput),
      ),
    [scoreRows],
  );

  const remedialIndexed = useMemo(
    () =>
      scoreRows
        .map((row, idx) => ({ row, idx }))
        .filter(({ row }) => row.nilai < kkm || row.remedialInput.trim() !== ''),
    [scoreRows, kkm],
  );

  const pengayaanIndexed = useMemo(
    () =>
      scoreRows
        .map((row, idx) => ({ row, idx }))
        .filter(({ row }) => row.nilai >= kkm),
    [scoreRows, kkm],
  );

  const handleExportCsv = () => {
    if (mode === 'daftar_nilai' && subMode === 'rekap' && rekapQuery.data) {
      const rekap = rekapQuery.data;
      const headers = [
        'No',
        'NIS',
        'Nama Siswa',
        ...rekap.assessments.map((a) => `${a.judul} (KKM ${a.kkm})`),
        'Rata-rata',
        'Tuntas',
      ];
      const rows = rekap.students.map((st, idx) => [
        String(idx + 1),
        st.nis || '-',
        st.namaSiswa,
        ...rekap.assessments.map((a) => {
          const cell = st.scores[String(a.id)];
          return cell ? String(cell.nilaiAkhir) : '-';
        }),
        st.jumlahDinilai > 0 ? String(st.rataRata) : '-',
        `${st.jumlahTuntas}/${rekap.assessments.length}`,
      ]);
      downloadCsv(`leger-nilai-${rekap.kelas || 'semua'}.csv`, headers, rows);
      return;
    }

    if (!activeAssessment) return;
    const safeName = activeAssessment.judul.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const headers = ['No', 'NIS', 'Nama Siswa', 'Nilai Awal', 'Nilai Remedial', 'Nilai Akhir', 'Status KKM', 'Pengayaan', 'Catatan'];
    const rows = scoreRows.map((r, i) => {
      const akhir = effectiveScore(r.nilai, r.remedialInput);
      return [
        String(i + 1),
        r.nis || '-',
        r.namaSiswa,
        String(r.nilai),
        r.remedialInput.trim() || '-',
        String(akhir),
        akhir >= kkm ? 'Tuntas' : 'Belum Tuntas',
        r.pengayaan || '-',
        r.catatan || '-',
      ];
    });
    downloadCsv(`nilai-${activeAssessment.kelas}-${safeName || 'penilaian'}.csv`, headers, rows);
  };

  const titleByMode: Record<PenilaianNilaiMode, { heading: string; printTitle: string }> = {
    daftar_nilai: {
      heading: 'Daftar Nilai Siswa',
      printTitle: 'DAFTAR NILAI HASIL BELAJAR SISWA',
    },
    analisis_penilaian: {
      heading: 'Analisis Hasil Penilaian',
      printTitle: 'LAPORAN ANALISIS HASIL PENILAIAN',
    },
    remedial_pengayaan: {
      heading: 'Program Remedial & Pengayaan',
      printTitle: 'PROGRAM REMEDIAL DAN PENGAYAAN',
    },
  };

  const meta = titleByMode[mode];

  return (
    <div className="space-y-6">
      <PrintKop
        profil={profil}
        title={meta.printTitle}
        subtitle={
          activeAssessment
            ? `${activeAssessment.judul} · ${activeAssessment.mapel} · Kelas ${activeAssessment.kelas} · KKM ${activeAssessment.kkm}`
            : undefined
        }
      />

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-5 print:border-0 print:p-0 print:shadow-none">
        <div className="-mx-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 pb-4 no-print print:mx-0 print:px-0">
          <div>
            <h1 className="text-[13px] font-medium">{meta.heading}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(subMode === 'rekap' && mode === 'daftar_nilai' ? (rekapQuery.data?.students.length ?? 0) > 0 : activeAssessment !== null) ? (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                >
                  <FileXls size={16} aria-hidden="true" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                >
                  <Printer size={16} aria-hidden="true" />
                  <span>Cetak</span>
                </button>
              </>
            ) : null}
            {mode === 'daftar_nilai' ? (
              <button
                type="button"
                onClick={openCreateModal}
                disabled={mapelChoices.length === 0}
                title={
                  mapelChoices.length === 0
                    ? 'Belum ada jadwal mengajar pada periode aktif.'
                    : undefined
                }
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                <Plus size={16} weight="bold" aria-hidden="true" />
                <span>Buat Penilaian</span>
              </button>
            ) : null}
          </div>
        </div>

        {notice ? (
          <div
            role="status"
            aria-live="polite"
            className={`no-print rounded-xl border px-4 py-3 text-center text-sm ${
              notice.type === 'ok'
                ? 'border-[var(--success)]/30 bg-[var(--success-bg)] text-[var(--success)]'
                : 'border-[var(--danger)]/30 bg-[var(--danger-bg)] text-[var(--danger)]'
            }`}
          >
            {notice.text}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 no-print">
          <label htmlFor="nilai-filter-kelas" className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Filter Kelas</span>
            <select
              id="nilai-filter-kelas"
              value={filterKelas}
              onChange={(e) => setFilterKelas(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            >
              <option value="">Semua Kelas</option>
              {kelasOptions.map((kls) => (
                <option key={kls} value={kls}>
                  {kls}
                </option>
              ))}
            </select>
          </label>

          <label htmlFor="nilai-filter-semester" className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Semester</span>
            <select
              id="nilai-filter-semester"
              value={filterSemester}
              onChange={(e) => setFilterSemester(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            >
              <option value="">Semua Semester</option>
              {SEMESTER_OPTIONS.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
          </label>

          <label htmlFor="nilai-pilih-instrumen" className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Instrumen Penilaian Aktif</span>
            <select
              id="nilai-pilih-instrumen"
              value={effectiveSelectedId ?? ''}
              onChange={(e) => setSelectedId(e.target.value ? Number(e.target.value) : null)}
              disabled={assessments.length === 0}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm disabled:opacity-60"
            >
              {assessments.length === 0 ? (
                <option value="">Belum ada instrumen penilaian</option>
              ) : (
                assessments.map((a) => (
                  <option key={a.id} value={a.id}>
                    [{a.kelas}] {a.judul} ({a.kategori})
                  </option>
                ))
              )}
            </select>
          </label>
        </div>

        {mode === 'daftar_nilai' && assessments.length > 0 ? (
          <div className="-mx-5 flex items-center gap-2 border-b border-[var(--border-subtle)] px-5 pb-2 no-print" role="tablist" aria-label="Tampilan Daftar Nilai">
            <button
              type="button"
              role="tab"
              aria-selected={subMode === 'input'}
              onClick={() => setSubMode('input')}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium cursor-pointer transition-colors ${
                subMode === 'input'
                  ? 'bg-[var(--primary)] text-white'
                  : 'text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text)]'
              }`}
            >
              Input Per Penilaian
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subMode === 'rekap'}
              onClick={() => setSubMode('rekap')}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium cursor-pointer transition-colors ${
                subMode === 'rekap'
                  ? 'bg-[var(--primary)] text-white'
                  : 'text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text)]'
              }`}
            >
              Leger Nilai Lintas Penilaian
            </button>
          </div>
        ) : null}

        {mode === 'daftar_nilai' && subMode === 'rekap' && assessments.length > 0 ? (
          rekapQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-[var(--text-muted)]">
              <CircleNotch size={18} className="animate-spin" aria-hidden="true" />
              <span>Menghitung leger nilai semester...</span>
            </div>
          ) : !rekapQuery.data || rekapQuery.data.assessments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-sm text-[var(--text-muted)]">
              Belum ada data penilaian pada filter kelas/semester ini untuk direkap.
            </div>
          ) : (
            <div className="space-y-3">
              <h2 className="text-base font-semibold">
                Leger Rekap Nilai — Kelas {rekapQuery.data.kelas}
              </h2>
              <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] print:rounded-none print:border-0">
                <table className="print-doc-table w-full text-left text-sm">
                  <thead className="bg-[var(--surface-muted)]/50 text-xs text-[var(--text-muted)]">
                    <tr>
                      <th className="px-3 py-3 font-medium">No</th>
                      <th className="px-3 py-3 font-medium">NIS</th>
                      <th className="px-3 py-3 font-medium">Nama Siswa</th>
                      {rekapQuery.data.assessments.map((ass) => (
                        <th key={ass.id} className="px-3 py-3 font-medium whitespace-nowrap">
                          <div>{ass.judul}</div>
                          <div className="text-[10px] font-normal">KKM {ass.kkm}</div>
                        </th>
                      ))}
                      <th className="px-3 py-3 font-medium">Rata-rata</th>
                      <th className="px-3 py-3 font-medium">Tuntas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {rekapQuery.data.students.map((st, idx) => (
                      <tr key={`${st.siswaId ?? 'r'}-${st.namaSiswa}-${idx}`}>
                        <td className="px-3 py-2.5">{idx + 1}</td>
                        <td className="px-3 py-2.5 text-xs text-[var(--text-muted)]">{st.nis || '-'}</td>
                        <td className="px-3 py-2.5 font-medium whitespace-nowrap">{st.namaSiswa}</td>
                        {rekapQuery.data!.assessments.map((ass) => {
                          const score = st.scores[String(ass.id)];
                          return (
                            <td
                              key={ass.id}
                              className={`px-3 py-2.5 ${
                                score && !score.tuntas ? 'font-semibold text-[var(--danger)] dark:text-red-400' : ''
                              }`}
                            >
                              {score ? score.nilaiAkhir : '-'}
                            </td>
                          );
                        })}
                        <td className="px-3 py-2.5 font-normal">
                          {st.jumlahDinilai > 0 ? st.rataRata : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-xs">
                          {st.jumlahTuntas} / {rekapQuery.data!.assessments.length}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        ) : (
          <>
        {mode === 'daftar_nilai' && assessments.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] no-print">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--surface-muted)]/50 text-xs text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Penilaian</th>
                  <th className="px-4 py-3 font-medium">Kelas</th>
                  <th className="px-4 py-3 font-medium">KKM</th>
                  <th className="px-4 py-3 font-medium">Rata-rata</th>
                  <th className="px-4 py-3 font-medium">Tuntas</th>
                  <th className="px-4 py-3 font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {assessments.map((item) => {
                  const isActive = item.id === effectiveSelectedId;
                  return (
                    <tr
                      key={item.id}
                      className={isActive ? 'bg-[var(--primary)]/5' : 'hover:bg-[var(--surface-muted)]/25'}
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          className={`text-left font-medium cursor-pointer ${
                            isActive ? 'text-[var(--primary)]' : 'text-[var(--text)] hover:text-[var(--primary)]'
                          }`}
                        >
                          {item.judul}
                        </button>
                        <div className="text-xs text-[var(--text-muted)]">
                          {item.kategori} · {item.mapel} · {item.semester} {item.tahunPelajaran}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium">{item.kelas}</td>
                      <td className="px-4 py-3">{item.kkm}</td>
                      <td className="px-4 py-3">{item.totalSiswa > 0 ? item.rataRata : '-'}</td>
                      <td className="px-4 py-3">
                        {item.totalSiswa > 0 ? `${item.tuntasCount} / ${item.totalSiswa}` : 'Belum diisi'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditHeaderModal(item)}
                            aria-label={`Edit info ${item.judul}`}
                            className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-md border border-[var(--border-subtle)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                          >
                            <PencilSimple size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const yakin = await confirm({
                                title: 'Hapus daftar nilai?',
                                description: `Penilaian "${item.judul}" beserta seluruh nilai siswanya akan dihapus.`,
                              });
                              if (yakin) {
                                delMut.mutate(item.id);
                              }
                            }}
                            aria-label={`Hapus ${item.judul}`}
                            className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-md border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
                          >
                            <Trash size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}

        {listQuery.isLoading || detailQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-[var(--text-muted)]">
            <CircleNotch size={18} className="animate-spin" aria-hidden="true" />
            <span>Memuat data penilaian siswa...</span>
          </div>
        ) : !activeAssessment ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center">
            <p className="text-sm text-[var(--text-muted)]">
              {mode === 'daftar_nilai'
                ? 'Belum ada instrumen penilaian.'
                : 'Belum ada instrumen penilaian.'}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="print-only">
              <DocIdentity
                rows={[
                  { label: 'Mata Pelajaran', value: activeAssessment.mapel },
                  { label: 'Kelas / Rombel', value: activeAssessment.kelas },
                  {
                    label: 'Tahun / Semester',
                    value: `${activeAssessment.tahunPelajaran} — Semester ${activeAssessment.semester}`,
                  },
                  { label: 'KKM / Rata-rata', value: `${kkm} / ${analytics.rataRata}` },
                  {
                    label: 'Ketuntasan Klasikal',
                    value: `${analytics.tuntasCount} dari ${analytics.total} siswa (${analytics.persentaseTuntas}%)`,
                  },
                  { label: 'Guru Mata Pelajaran', value: user.nama },
                ]}
              />
            </div>

            <div className="no-print grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {[
                { label: 'Jumlah Siswa', value: String(analytics.total) },
                { label: `KKM / Rata-rata`, value: `${kkm} / ${analytics.rataRata}` },
                { label: 'Tuntas KKM', value: `${analytics.tuntasCount} (${analytics.persentaseTuntas}%)` },
                { label: 'Belum Tuntas', value: String(analytics.belumTuntasCount) },
                { label: 'Min / Maks Nilai', value: `${analytics.terendah} / ${analytics.tertinggi}` },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)]/30 p-3.5"
                >
                  <div className="text-xs text-[var(--text-muted)]">{stat.label}</div>
                  <div className="mt-1 text-lg font-semibold text-[var(--text)]">{stat.value}</div>
                </div>
              ))}
            </div>

            {mode === 'daftar_nilai' ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold">
                    Input Nilai — {activeAssessment.judul} (Kelas {activeAssessment.kelas})
                  </h2>
                  <button
                    type="button"
                    disabled={updateMut.isPending || scoreRows.length === 0}
                    onClick={handleSaveScores}
                    className="no-print inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--success)] px-5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {updateMut.isPending ? (
                      <CircleNotch size={16} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Check size={16} weight="bold" aria-hidden="true" />
                    )}
                    <span>Simpan Semua Nilai</span>
                  </button>
                </div>

                {scoreRows.length === 0 ? (
                  <p className="rounded-xl border border-[var(--border-subtle)] p-6 text-center text-sm text-[var(--text-muted)]">
                    Belum ada siswa aktif di kelas {activeAssessment.kelas}. Tambahkan data siswa melalui menu Admin.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] print:rounded-none print:border-0">
                    <table className="print-doc-table w-full text-left text-sm">
                      <thead className="bg-[var(--surface-muted)]/50 text-xs text-[var(--text-muted)]">
                        <tr>
                          <th className="px-3 py-3 font-medium">No</th>
                          <th className="px-3 py-3 font-medium">NIS</th>
                          <th className="px-3 py-3 font-medium">Nama Siswa</th>
                          <th className="px-3 py-3 font-medium">Nilai (0-100)</th>
                          <th className="px-3 py-3 font-medium">Remedial</th>
                          <th className="px-3 py-3 font-medium">Nilai Akhir</th>
                          <th className="px-3 py-3 font-medium">Status</th>
                          <th className="px-3 py-3 font-medium">Catatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {scoreRows.map((row, idx) => {
                          const akhir = effectiveScore(row.nilai, row.remedialInput);
                          const isTuntas = akhir >= kkm;
                          return (
                            <tr key={`${row.siswaId ?? 'x'}-${row.namaSiswa}-${idx}`}>
                              <td className="px-3 py-2">{idx + 1}</td>
                              <td className="px-3 py-2 text-xs text-[var(--text-muted)]">{row.nis || '-'}</td>
                              <td className="px-3 py-2 font-medium">{row.namaSiswa}</td>
                              <td className="px-3 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={row.nilai}
                                  aria-label={`Nilai ${row.namaSiswa}`}
                                  onChange={(e) =>
                                    updateRowField(idx, {
                                      nilai: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                                    })
                                  }
                                  className="w-20 min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-sm print:border-0 print:px-0"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  placeholder="-"
                                  value={row.remedialInput}
                                  aria-label={`Nilai remedial ${row.namaSiswa}`}
                                  onChange={(e) => updateRowField(idx, { remedialInput: e.target.value })}
                                  className="w-20 min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-sm print:border-0 print:px-0"
                                />
                              </td>
                              <td className="px-3 py-2 font-normal">{akhir}</td>
                              <td className="px-3 py-2">
                                <span
                                  className={`text-xs font-semibold ${
                                    isTuntas
                                      ? 'text-[var(--success)] dark:text-fern-300'
                                      : 'text-[var(--danger)] dark:text-red-400'
                                  }`}
                                >
                                  {isTuntas ? 'Tuntas' : 'Belum Tuntas'}
                                </span>
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  value={row.catatan}
                                  placeholder="Catatan guru..."
                                  aria-label={`Catatan ${row.namaSiswa}`}
                                  onChange={(e) => updateRowField(idx, { catatan: e.target.value })}
                                  className="w-44 min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-xs print:border-0 print:px-0"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : null}

            {mode === 'analisis_penilaian' ? (
              <div className="space-y-6">
                <div className="rounded-xl border border-[var(--border-subtle)] p-4 space-y-3">
                  <h2 className="text-sm font-semibold">Distribusi Capaian Nilai Terhadap KKM ({kkm})</h2>
                  <div className="space-y-2.5">
                    {analytics.brackets.map((b) => {
                      const pct = analytics.total > 0 ? Math.round((b.count / analytics.total) * 100) : 0;
                      return (
                        <div key={b.label} className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="font-medium text-[var(--text)]">{b.label}</span>
                            <span className="text-[var(--text-muted)]">
                              {b.count} siswa ({pct}%)
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-sm bg-[var(--surface-muted)]">
                            <div
                              className="h-full bg-[var(--primary)] transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <h2 className="text-sm font-semibold">Peringkat & Prioritas Tindak Lanjut Siswa</h2>
                  <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] print:rounded-none print:border-0">
                    <table className="print-doc-table w-full text-left text-sm">
                      <thead className="bg-[var(--surface-muted)]/50 text-xs text-[var(--text-muted)]">
                        <tr>
                          <th className="px-4 py-3 font-medium">No</th>
                          <th className="px-4 py-3 font-medium">NIS</th>
                          <th className="px-4 py-3 font-medium">Nama Siswa</th>
                          <th className="px-4 py-3 font-medium">Nilai Akhir</th>
                          <th className="px-4 py-3 font-medium">Selisih KKM</th>
                          <th className="px-4 py-3 font-medium">Rekomendasi Tindak Lanjut</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {sortedForAnalysis.map((r, idx) => {
                          const akhir = effectiveScore(r.nilai, r.remedialInput);
                          const diff = akhir - kkm;
                          return (
                            <tr key={`${r.siswaId ?? 'a'}-${r.namaSiswa}-${idx}`}>
                              <td className="px-4 py-2.5">{idx + 1}</td>
                              <td className="px-4 py-2.5 text-xs text-[var(--text-muted)]">{r.nis || '-'}</td>
                              <td className="px-4 py-2.5 font-medium">{r.namaSiswa}</td>
                              <td className="px-4 py-2.5 font-normal">{akhir}</td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={
                                    diff >= 0 ? 'text-[var(--success)] dark:text-fern-300' : 'text-[var(--danger)] dark:text-red-400'
                                  }
                                >
                                  {diff >= 0 ? `+${diff}` : diff}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-xs">
                                {akhir < kkm
                                  ? 'Wajib Remedial / Bimbingan Ulang'
                                  : akhir >= 86
                                    ? 'Pengayaan Tantangan / Tutor Sebaya'
                                    : 'Tuntas — Lanjut Materi Berikutnya'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : null}

            {mode === 'remedial_pengayaan' ? (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-end gap-2 no-print">
                  <button
                    type="button"
                    disabled={updateMut.isPending || scoreRows.length === 0}
                    onClick={handleSaveScores}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--success)] px-5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {updateMut.isPending ? (
                      <CircleNotch size={16} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Check size={16} weight="bold" aria-hidden="true" />
                    )}
                    <span>Simpan Remedial & Pengayaan</span>
                  </button>
                </div>

                <div className="space-y-3">
                  <h2 className="text-sm font-semibold text-[var(--danger)] dark:text-red-400">
                    Peserta Program Remedial ({remedialIndexed.length} Siswa)
                  </h2>
                  {remedialIndexed.length === 0 ? (
                    <p className="rounded-xl border border-[var(--border-subtle)] p-4 text-xs text-[var(--text-muted)]">
                      Seluruh siswa sudah mencapai KKM ({kkm}). Tidak ada peserta remedial.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] print:rounded-none print:border-0">
                      <table className="print-doc-table w-full text-left text-sm">
                        <thead className="bg-[var(--surface-muted)]/50 text-xs text-[var(--text-muted)]">
                          <tr>
                            <th className="px-3 py-3 font-medium">Nama Siswa</th>
                            <th className="px-3 py-3 font-medium">Nilai Awal</th>
                            <th className="px-3 py-3 font-medium">Nilai Remedial</th>
                            <th className="px-3 py-3 font-medium">Status Akhir</th>
                            <th className="px-3 py-3 font-medium">Materi / Bentuk Remedial</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {remedialIndexed.map(({ row, idx }) => {
                            const akhir = effectiveScore(row.nilai, row.remedialInput);
                            const tuntasRem = akhir >= kkm;
                            return (
                              <tr key={`${row.siswaId ?? 'r'}-${row.namaSiswa}-${idx}`}>
                                <td className="px-3 py-2 font-medium">{row.namaSiswa}</td>
                                <td className="px-3 py-2">{row.nilai}</td>
                                <td className="px-3 py-2">
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    placeholder="-"
                                    aria-label={`Nilai remedial ${row.namaSiswa}`}
                                    value={row.remedialInput}
                                    onChange={(e) => updateRowField(idx, { remedialInput: e.target.value })}
                                    className="w-24 min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-sm print:border-0 print:bg-transparent print:px-0"
                                  />
                                </td>
                                <td className="px-3 py-2">
                                  <span
                                    className={`text-xs font-semibold ${
                                      tuntasRem
                                        ? 'text-[var(--success)] dark:text-fern-300'
                                        : 'text-[var(--danger)] dark:text-red-400'
                                    }`}
                                  >
                                    {tuntasRem ? `Tuntas (${akhir})` : `Belum Tuntas (${akhir})`}
                                  </span>
                                </td>
                                <td className="px-3 py-2">
                                  <input
                                    type="text"
                                    value={row.catatan}
                                    placeholder="Misal: Tes ulang lisan / latihan terbimbing"
                                    aria-label={`Bentuk remedial ${row.namaSiswa}`}
                                    onChange={(e) => updateRowField(idx, { catatan: e.target.value })}
                                    className="w-64 min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-xs print:w-auto print:border-0 print:bg-transparent print:px-0"
                                  />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <h2 className="text-sm font-semibold text-[var(--success)] dark:text-fern-300">
                    Peserta Program Pengayaan ({pengayaanIndexed.length} Siswa)
                  </h2>
                  {pengayaanIndexed.length === 0 ? (
                    <p className="rounded-xl border border-[var(--border-subtle)] p-4 text-xs text-[var(--text-muted)]">
                      Belum ada siswa yang mencapai KKM pada penilaian ini.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] print:rounded-none print:border-0">
                      <table className="print-doc-table w-full text-left text-sm">
                        <thead className="bg-[var(--surface-muted)]/50 text-xs text-[var(--text-muted)]">
                          <tr>
                            <th className="px-3 py-3 font-medium">Nama Siswa</th>
                            <th className="px-3 py-3 font-medium">Nilai</th>
                            <th className="px-3 py-3 font-medium">Program / Tugas Pengayaan</th>
                            <th className="px-3 py-3 font-medium">Catatan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {pengayaanIndexed.map(({ row, idx }) => (
                            <tr key={`${row.siswaId ?? 'p'}-${row.namaSiswa}-${idx}`}>
                              <td className="px-3 py-2 font-medium">{row.namaSiswa}</td>
                              <td className="px-3 py-2 font-normal">{row.nilai}</td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  value={row.pengayaan}
                                  placeholder="Misal: Soal HOTS / Tutor Sebaya / Proyek Mini"
                                  aria-label={`Pengayaan ${row.namaSiswa}`}
                                  onChange={(e) => updateRowField(idx, { pengayaan: e.target.value })}
                                  className="w-64 min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-xs print:w-auto print:border-0 print:bg-transparent print:px-0"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  value={row.catatan}
                                  placeholder="Keterangan capaian..."
                                  aria-label={`Catatan pengayaan ${row.namaSiswa}`}
                                  onChange={(e) => updateRowField(idx, { catatan: e.target.value })}
                                  className="w-52 min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-xs print:w-auto print:border-0 print:bg-transparent print:px-0"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        )}
          </>
        )}
      </section>

      <PrintSignature profil={profil} user={user} />

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingHeaderId !== null ? 'Edit Informasi Penilaian' : 'Buat Daftar Penilaian Baru'}
      >
        <form onSubmit={handleSaveModal} className="space-y-4">
          <label htmlFor="nilai-modal-judul" className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Judul Penilaian *</span>
            <input
              id="nilai-modal-judul"
              required
              minLength={2}
              value={formState.judul}
              onChange={(e) => setFormState({ ...formState, judul: e.target.value })}
              placeholder="Contoh: Sumatif Bab 1 — Bilangan Bulat"
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label htmlFor="nilai-modal-kategori" className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Kategori</span>
              <select
                id="nilai-modal-kategori"
                value={formState.kategori}
                onChange={(e) => setFormState({ ...formState, kategori: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              >
                {NILAI_KATEGORI_OPTIONS.map((kat) => (
                  <option key={kat} value={kat}>
                    {kat}
                  </option>
                ))}
              </select>
            </label>

            <label htmlFor="nilai-modal-kelas" className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Kelas</span>
              <select
                id="nilai-modal-kelas"
                value={formState.kelas}
                onChange={(e) => setFormState({ ...formState, kelas: e.target.value })}
                disabled={modalKelasOptions.length === 0}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm disabled:opacity-60"
              >
                {modalKelasOptions.length === 0 ? (
                  <option value="">
                    {isJadwalLoading ? 'Memuat jadwal mengajar...' : 'Belum ada kelas di jadwal'}
                  </option>
                ) : (
                  modalKelasOptions.map((kls) => (
                    <option key={kls} value={kls}>
                      {kls}
                    </option>
                  ))
                )}
              </select>
            </label>

            <label htmlFor="nilai-modal-mapel" className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Mata Pelajaran</span>
              <select
                id="nilai-modal-mapel"
                value={formState.mapel}
                onChange={(e) => {
                  const nextMapel = e.target.value;
                  setFormState((prev) => {
                    const nextKelasOptions = kelasOptionsFor(nextMapel);
                    return {
                      ...prev,
                      mapel: nextMapel,
                      kelas:
                        prev.kelas && nextKelasOptions.includes(prev.kelas)
                          ? prev.kelas
                          : nextKelasOptions[0] || prev.kelas,
                    };
                  });
                }}
                disabled={mapelChoices.length === 0 && !formState.mapel}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm disabled:opacity-60"
              >
                {mapelChoices.length === 0 && !formState.mapel ? (
                  <option value="">
                    {isJadwalLoading ? 'Memuat jadwal mengajar...' : 'Belum ada jadwal mengajar'}
                  </option>
                ) : (
                  withCurrentOption(mapelChoices, formState.mapel).map((mp) => (
                    <option key={mp} value={mp}>
                      {mp}
                    </option>
                  ))
                )}
              </select>
            </label>

            <label htmlFor="nilai-modal-kkm" className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Nilai KKM / KKTP (0–100)</span>
              <input
                id="nilai-modal-kkm"
                type="number"
                min={0}
                max={100}
                required
                value={formState.kkm}
                onChange={(e) => setFormState({ ...formState, kkm: Number(e.target.value) || 0 })}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              />
            </label>

            <label htmlFor="nilai-modal-tahun" className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Tahun Pelajaran</span>
              <select
                id="nilai-modal-tahun"
                value={formState.tahunPelajaran}
                onChange={(e) => setFormState({ ...formState, tahunPelajaran: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              >
                {tahunOptions.map((th) => (
                  <option key={th} value={th}>
                    {th}
                  </option>
                ))}
              </select>
            </label>

            <label htmlFor="nilai-modal-semester" className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Semester</span>
              <select
                id="nilai-modal-semester"
                value={formState.semester}
                onChange={(e) =>
                  setFormState({ ...formState, semester: e.target.value as 'Ganjil' | 'Genap' })
                }
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </label>
          </div>

          <div className="space-y-1 text-xs">
            <label htmlFor="nilai-modal-tanggal" className="block font-semibold text-[var(--text-muted)]">
              Tanggal Pelaksanaan
            </label>
            <DatePickerInput
              id="nilai-modal-tanggal"
              value={formState.tanggal}
              onChange={(val) => setFormState({ ...formState, tanggal: val })}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            />
          </div>

          <label htmlFor="nilai-modal-keterangan" className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Keterangan</span>
            <input
              id="nilai-modal-keterangan"
              value={formState.keterangan}
              onChange={(e) => setFormState({ ...formState, keterangan: e.target.value })}
              placeholder="Catatan ruang lingkup materi atau bentuk soal (opsional)"
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            />
          </label>

          <div className="-mx-4 flex justify-end gap-2 border-t border-[var(--border-subtle)] px-4 pt-3 sm:-mx-6 sm:px-6">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={createMut.isPending || updateMut.isPending}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              {createMut.isPending || updateMut.isPending ? (
                <CircleNotch size={16} className="animate-spin" aria-hidden="true" />
              ) : null}
              <span>{editingHeaderId !== null ? 'Simpan Perubahan' : 'Buat & Input Nilai'}</span>
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

