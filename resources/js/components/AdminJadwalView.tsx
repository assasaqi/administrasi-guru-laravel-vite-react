import {
  buildJamSlotRanges,
  findJadwalConflicts,
  formatJamSlots,
  HARI_OPTIONS,
  KELAS_OPTIONS,
  MAPEL_OPTIONS,
  parseJamSlots,
  TOTAL_JAM_PELAJARAN,
  type DaftarGuruItem,
  type GuruAccountItem,
  type JamBelajarItem,
  type JadwalItem,
} from '@madrasah/shared';
import { CircleNotch, Clock, PencilSimple, Plus, Trash, Warning } from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { useLembagaProfil, withCurrentOption } from '../lib/useLembagaData';
import { useConfirm } from './ConfirmDialog';
import { ModalDialog } from './ModalDialog';
import { TableRowActions } from './TableRowActions';

const JAM_SLOTS = Array.from({ length: TOTAL_JAM_PELAJARAN }, (_, idx) => idx + 1);
const JAM_DEFAULT = { masuk: '07:00', pulang: '13:00' } as const;

const GURU_CHIP_PALETTE = [
  'bg-emerald-50 text-emerald-900 border-emerald-300',
  'bg-sky-50 text-sky-900 border-sky-300',
  'bg-amber-50 text-amber-900 border-amber-300',
  'bg-violet-50 text-violet-900 border-violet-300',
  'bg-rose-50 text-rose-900 border-rose-300',
  'bg-teal-50 text-teal-900 border-teal-300',
  'bg-orange-50 text-orange-900 border-orange-300',
  'bg-indigo-50 text-indigo-900 border-indigo-300',
  'bg-cyan-50 text-cyan-900 border-cyan-300',
  'bg-fuchsia-50 text-fuchsia-900 border-fuchsia-300',
  'bg-lime-50 text-lime-900 border-lime-300',
  'bg-blue-50 text-blue-900 border-blue-300',
  'bg-pink-50 text-pink-900 border-pink-300',
  'bg-yellow-50 text-yellow-900 border-yellow-300',
  'bg-purple-50 text-purple-900 border-purple-300',
  'bg-slate-100 text-slate-900 border-slate-300',
] as const;

function hashTeacherName(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

interface AdminJadwalViewProps {
  jadwalList: JadwalItem[];
  guruList: GuruAccountItem[];
  daftarGuruList: DaftarGuruItem[];
}

export function AdminJadwalView({ jadwalList, guruList, daftarGuruList }: AdminJadwalViewProps) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { tahunPelajaranAktif, semesterAktif } = useLembagaProfil();

  const [kelasFilter, setKelasFilter] = useState<string>('');

  const jamQuery = useQuery({ queryKey: ['jam-belajar'], queryFn: () => api.listJamBelajar() });

  // Pilihan kelas diambil dari master halaman Kelas (lembaga_kelas) agar selalu sinkron.
  const kelasQuery = useQuery({
    queryKey: ['admin', 'lembaga', 'kelas'],
    queryFn: () => api.listLembagaKelas(),
  });

  const kelasOptions = useMemo(() => {
    const names = (kelasQuery.data?.items ?? [])
      .map((k) => k.nama.trim())
      .filter(Boolean);
    if (names.length > 0) return names;
    return kelasQuery.isLoading ? [] : [...KELAS_OPTIONS];
  }, [kelasQuery.data?.items, kelasQuery.isLoading]);

  useEffect(() => {
    if (kelasOptions.length > 0 && !kelasOptions.includes(kelasFilter)) {
      setKelasFilter(kelasOptions[0]);
    }
  }, [kelasOptions, kelasFilter]);

  // Pilihan mapel diambil dari master Mata Pelajaran agar ejaan selalu sama
  // dengan data JJM yang dipakai RPE.
  const mapelQuery = useQuery({
    queryKey: ['admin', 'lembaga', 'mapel'],
    queryFn: () => api.listLembagaMapel(),
  });

  const mapelMaster = useMemo(() => mapelQuery.data?.items ?? [], [mapelQuery.data]);

  const mapelOptions = useMemo(() => {
    const names = mapelMaster.map((m) => m.nama);
    return names.length > 0 ? names : [...MAPEL_OPTIONS];
  }, [mapelMaster]);

  const jamByHari = useMemo(() => {
    const map = new Map<string, JamBelajarItem>();
    for (const item of jamQuery.data?.items ?? []) map.set(item.hari, item);
    return map;
  }, [jamQuery.data]);

  const jamRangesByHari = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const hari of HARI_OPTIONS) {
      const item = jamByHari.get(hari);
      map.set(hari, item ? buildJamSlotRanges(item.jamMasuk, item.jamPulang) : []);
    }
    return map;
  }, [jamByHari]);

  const seragamJam = useMemo(() => {
    const items = HARI_OPTIONS.map((hari) => jamByHari.get(hari));
    const first = items[0];
    if (!first) return false;
    return items.every(
      (item) => item && item.jamMasuk === first.jamMasuk && item.jamPulang === first.jamPulang,
    );
  }, [jamByHari]);

  const [jamModalOpen, setJamModalOpen] = useState(false);
  const [jamErr, setJamErr] = useState('');
  const [jamForm, setJamForm] = useState<Record<string, { masuk: string; pulang: string }>>({});

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formErr, setFormErr] = useState('');
  const [selectedSlots, setSelectedSlots] = useState<number[]>([1, 2]);
  const [form, setForm] = useState({
    guruNama: '',
    hari: HARI_OPTIONS[0] as string,
    kelas: '',
    mapel: MAPEL_OPTIONS[0] as string,
    keterangan: '',
  });

  const teacherAccounts = useMemo(() => {
    const map = new Map<string, { nama: string; mapel: string }>();
    for (const g of daftarGuruList) {
      if (g.status === 'Aktif') map.set(g.nama, { nama: g.nama, mapel: g.mapel });
    }
    for (const acc of guruList) {
      if (acc.role !== 'admin' && acc.status === 'Aktif' && !map.has(acc.nama)) {
        map.set(acc.nama, { nama: acc.nama, mapel: acc.mapel });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.nama.localeCompare(b.nama));
  }, [daftarGuruList, guruList]);

  const teacherChoices = useMemo(() => {
    const names = teacherAccounts.map((acc) => acc.nama);
    if (form.guruNama && !names.includes(form.guruNama)) {
      names.unshift(form.guruNama);
    }
    return names;
  }, [teacherAccounts, form.guruNama]);

  // Mapel akun guru terpilih. Dipakai untuk mengisi otomatis dan memperingatkan
  // bila mapel jadwal berbeda dari mapel akun.
  const teacherMapel = useMemo(() => {
    const acc = teacherAccounts.find((t) => t.nama === form.guruNama);
    return (acc?.mapel ?? '').trim();
  }, [teacherAccounts, form.guruNama]);

  const mapelByTeacher = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of teacherAccounts) map.set(t.nama, t.mapel.trim());
    return map;
  }, [teacherAccounts]);

  // Tetapkan warna unik & stabil per guru berdasarkan daftar guru terurut.
  const guruColorMap = useMemo(() => {
    const names = new Set<string>();
    for (const t of teacherAccounts) names.add(t.nama.trim());
    for (const j of jadwalList) {
      const n = j.guruNama.trim();
      if (n) names.add(n);
    }
    const sorted = Array.from(names).sort((a, b) => a.localeCompare(b));
    const map = new Map<string, string>();
    sorted.forEach((name, idx) => {
      map.set(name, GURU_CHIP_PALETTE[idx % GURU_CHIP_PALETTE.length]);
    });
    return map;
  }, [teacherAccounts, jadwalList]);

  const guruChipColor = (guruNama: string): string => {
    const key = guruNama.trim();
    return guruColorMap.get(key) ?? GURU_CHIP_PALETTE[hashTeacherName(key) % GURU_CHIP_PALETTE.length];
  };

  const mapelMismatch =
    teacherMapel !== '' && teacherMapel !== '-' && form.mapel !== '' && teacherMapel !== form.mapel;

  const selectedMapelJjm = useMemo(() => {
    const row = mapelMaster.find((m) => m.nama === form.mapel);
    return row && row.jjm > 0 ? row.jjm : null;
  }, [mapelMaster, form.mapel]);

  const kelasChoices = useMemo(
    () => withCurrentOption(kelasOptions, form.kelas),
    [kelasOptions, form.kelas],
  );

  // Pastikan nilai mapel yang sedang dipakai selalu ada di daftar pilihan,
  // meski master mapel sudah diubah operator.
  const mapelChoices = useMemo(() => {
    if (form.mapel && !mapelOptions.includes(form.mapel)) {
      return [form.mapel, ...mapelOptions];
    }
    return mapelOptions;
  }, [mapelOptions, form.mapel]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin'] });
    void queryClient.invalidateQueries({ queryKey: ['jadwal'] });
  };

  const resetForm = () => {
    setEditingId(null);
    setFormErr('');
    setSelectedSlots([1, 2]);
    setForm({
      guruNama: '',
      hari: HARI_OPTIONS[0],
      kelas: '',
      mapel: mapelOptions[0] ?? MAPEL_OPTIONS[0],
      keterangan: '',
    });
  };

  const openAdd = (preset?: { hari?: string; slot?: number }) => {
    saveMut.reset();
    setEditingId(null);
    setFormErr('');
    setSelectedSlots(preset?.slot ? [preset.slot] : [1, 2]);
    setForm({
      guruNama: '',
      hari: preset?.hari || HARI_OPTIONS[0],
      kelas: kelasFilter,
      mapel: mapelOptions[0] ?? MAPEL_OPTIONS[0],
      keterangan: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: JadwalItem) => {
    saveMut.reset();
    setEditingId(item.id);
    setFormErr('');
    const parsedSlots = parseJamSlots(item.jamKe);
    setSelectedSlots(parsedSlots.length > 0 ? parsedSlots : [1]);
    setForm({
      guruNama: item.guruNama,
      hari: item.hari,
      kelas: item.kelas,
      mapel: item.mapel,
      keterangan: item.keterangan || '',
    });
    setModalOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const jamKe = formatJamSlots(selectedSlots);
      const payload = { ...form, jamKe };
      return editingId !== null
        ? api.updateJadwal(editingId, payload)
        : api.createJadwal(payload);
    },
    onSuccess: () => {
      setModalOpen(false);
      resetForm();
      invalidateAll();
    },
  });

  const delMut = useMutation({
    mutationFn: (id: number) => api.deleteJadwal(id),
    onSuccess: () => {
      setModalOpen(false);
      resetForm();
      invalidateAll();
    },
  });

  const jamSaveMut = useMutation({
    mutationFn: (items: JamBelajarItem[]) => api.updateJamBelajar(items),
    onSuccess: () => {
      setJamModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['jam-belajar'] });
    },
  });

  const openJamModal = () => {
    jamSaveMut.reset();
    setJamErr('');
    const next: Record<string, { masuk: string; pulang: string }> = {};
    for (const hari of HARI_OPTIONS) {
      const item = jamByHari.get(hari);
      next[hari] = {
        masuk: item?.jamMasuk || JAM_DEFAULT.masuk,
        pulang: item?.jamPulang || JAM_DEFAULT.pulang,
      };
    }
    setJamForm(next);
    setJamModalOpen(true);
  };

  // Deteksi bentrok pada seluruh jadwal yang ada
  const conflictMap = useMemo(() => {
    const map = new Map<number, string[]>();
    for (const item of jadwalList) {
      const conflicts = findJadwalConflicts(item, jadwalList, item.id);
      if (conflicts.length > 0) {
        map.set(
          item.id,
          conflicts.map((c) => c.message),
        );
      }
    }
    return map;
  }, [jadwalList]);

  // Deteksi bentrok langsung saat mengisi form di popup.
  // Nonaktif sampai guru dan kelas dipilih agar tidak ada tanda bentrok palsu
  // dari nilai default.
  const liveConflicts = useMemo(() => {
    const jamKe = formatJamSlots(selectedSlots);
    if (!form.guruNama.trim() || !form.kelas.trim() || !jamKe) return [];
    return findJadwalConflicts(
      {
        guruNama: form.guruNama,
        hari: form.hari,
        jamKe,
        kelas: form.kelas,
      },
      jadwalList,
      editingId ?? undefined,
    );
  }, [form.guruNama, form.hari, form.kelas, selectedSlots, jadwalList, editingId]);

  // Cek ketersediaan masing-masing slot 1..8 pada hari, guru, dan kelas terpilih.
  // Kosong selama guru/kelas belum dipilih.
  const slotConflictReasons = useMemo(() => {
    const reasons = new Map<number, string>();
    if (!form.guruNama.trim() || !form.kelas.trim()) return reasons;
    for (const slot of JAM_SLOTS) {
      const conflicts = findJadwalConflicts(
        {
          guruNama: form.guruNama,
          hari: form.hari,
          jamKe: `Jam ke-${slot}`,
          kelas: form.kelas,
        },
        jadwalList,
        editingId ?? undefined,
      );
      if (conflicts.length > 0) {
        reasons.set(slot, conflicts.map((c) => c.message).join(' | '));
      }
    }
    return reasons;
  }, [form.guruNama, form.hari, form.kelas, jadwalList, editingId]);

  const filteredJadwal = useMemo(() => {
    return jadwalList
      .filter((item) => item.kelas === kelasFilter)
      .sort((a, b) => a.kelas.localeCompare(b.kelas));
  }, [jadwalList, kelasFilter]);

  const stats = useMemo(() => {
    const gurus = new Set<string>();
    const classes = new Set<string>();
    let conflicts = 0;
    for (const item of filteredJadwal) {
      if (item.guruNama && item.guruNama !== '-') gurus.add(item.guruNama);
      if (item.kelas) classes.add(item.kelas);
      if (conflictMap.has(item.id)) conflicts++;
    }
    return {
      total: filteredJadwal.length,
      gurus: gurus.size,
      classes: classes.size,
      conflicts,
    };
  }, [filteredJadwal, conflictMap]);

  const toggleSlot = (slot: number) => {
    setFormErr('');
    setSelectedSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot].sort((a, b) => a - b),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 max-sm:flex-col max-sm:items-center max-sm:text-center">
        <div className="space-y-1.5 max-sm:flex max-sm:flex-col max-sm:items-center">
          <h1 className="text-[13px] font-medium">Jadwal Mengajar Guru Mapel</h1>
          <span className="inline-flex min-h-[30px] items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text-muted)]">
            Periode aktif: {tahunPelajaranAktif} · Semester {semesterAktif}
          </span>
        </div>
        <button
          type="button"
          onClick={() => openAdd()}
          className="btn-add inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
        >
          <Plus size={16} weight="bold" aria-hidden="true" />
          <span>Tambah Jadwal</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {[
          { label: 'Total Jadwal', val: stats.total, tone: 'text-[var(--primary)]' },
          { label: 'Guru Terjadwal', val: stats.gurus, tone: 'text-[var(--primary)]' },
          { label: 'Kelas Terisi', val: stats.classes, tone: 'text-[var(--primary)]' },
          {
            label: 'Jadwal Bentrok',
            val: stats.conflicts,
            tone: stats.conflicts > 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]',
          },
        ].map((s) => (
          <div
            key={s.label}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-2 shadow-[var(--shadow)] sm:rounded-2xl sm:p-4"
          >
            <div className="text-[9px] leading-tight text-[var(--text-muted)] sm:text-xs">{s.label}</div>
            <div className={`mt-0.5 text-base font-semibold sm:mt-1 sm:text-2xl ${s.tone}`}>{s.val}</div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 max-sm:flex-col max-sm:items-center max-sm:text-center">
          <h2 className="text-base font-semibold">Jadwal Mingguan</h2>
          <div className="filter-row-scroll max-sm:mx-auto">
            <button
              type="button"
              onClick={openJamModal}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-[11px] font-semibold text-[var(--primary)] hover:bg-[var(--nav-hover-bg)] sm:text-xs cursor-pointer"
            >
              <Clock size={15} aria-hidden="true" />
              <span>Atur Jam</span>
            </button>
            <select
              aria-label="Filter kelas"
              value={kelasFilter}
              onChange={(e) => setKelasFilter(e.target.value)}
              disabled={kelasOptions.length === 0}
              className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-[11px] font-semibold text-[var(--text)] sm:text-xs disabled:opacity-60"
            >
              {kelasOptions.length === 0 ? (
                <option value="">Memuat kelas...</option>
              ) : (
                kelasOptions.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Jadwal mengajar mingguan"
          className="table-wrapper rounded-xl border border-[var(--border-subtle)]"
        >
          <table
            className="w-full table-fixed text-left text-[10px] sm:text-xs"
            style={{ minWidth: 840 }}
          >
            <thead className="bg-[var(--surface-muted)] text-[13px] font-normal uppercase text-[var(--text-muted)] sm:text-xs">
              <tr>
                <th scope="col" className="w-24 border-b border-r border-[var(--border-subtle)] px-2 py-1.5 sm:px-3 sm:py-2.5">
                  Jam Ke-
                </th>
                {HARI_OPTIONS.map((hari) => (
                  <th
                    key={hari}
                    scope="col"
                    className="border-b border-r border-[var(--border-subtle)] px-2 py-1.5 last:border-r-0 sm:px-3 sm:py-2.5"
                  >
                    <span className="block">{hari}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {JAM_SLOTS.map((slot) => (
                <tr key={slot} className="group">
                  <th
                    scope="row"
                    className="border-b border-r border-[var(--border-subtle)] group-last:border-b-0 bg-[var(--surface-muted)]/60 px-2 py-1.5 font-normal text-[var(--text-muted)] align-top whitespace-nowrap sm:px-3 sm:py-2"
                  >
                    <span className="block">Jam ke-{slot}</span>
                    {seragamJam ? (
                      <span className="mt-0.5 block text-[11px] font-normal leading-none text-[var(--text-muted)]">
                        {jamRangesByHari.get(HARI_OPTIONS[0])?.[slot - 1] ?? ''}
                      </span>
                    ) : null}
                  </th>
                  {HARI_OPTIONS.map((hari) => {
                    const slotItems = filteredJadwal.filter(
                      (item) =>
                        item.hari === hari && parseJamSlots(item.jamKe).includes(slot),
                    );
                    return (
                      <td
                        key={hari}
                        onClick={() => openAdd({ hari, slot })}
                        title={`Klik untuk menambah jadwal pada ${hari} Jam ke-${slot}`}
                        className="group/cell min-w-[120px] border-b border-r border-[var(--border-subtle)] group-last:border-b-0 p-1.5 align-top transition-colors hover:bg-[var(--surface-muted)]/70 last:border-r-0 cursor-pointer"
                      >
                        {!seragamJam ? (
                          <div className="mb-0.5 px-1 text-[9px] leading-none text-[var(--text-muted)]">
                            {jamRangesByHari.get(hari)?.[slot - 1] ?? ''}
                          </div>
                        ) : null}
                        <div className="flex min-h-[48px] flex-col gap-1">
                          {slotItems.length === 0 ? (
                            <span
                              className="pointer-events-none flex min-h-[48px] items-center justify-center rounded-md border border-dashed border-[var(--border-subtle)] text-[var(--text-muted)] opacity-70 transition-opacity group-hover/cell:opacity-100"
                              aria-hidden="true"
                            >
                              <Plus size={14} weight="bold" />
                            </span>
                          ) : null}
                          {slotItems.map((item) => {
                            const isConflict = conflictMap.has(item.id);
                            const guruMapel = mapelByTeacher.get(item.guruNama) ?? '';
                            const mapelBeda =
                              guruMapel !== '' && guruMapel !== '-' && guruMapel !== item.mapel;
                            return (
                              <div
                                key={item.id}
                                className={`flex w-full items-stretch overflow-hidden rounded-md border text-[11px] leading-tight transition-colors ${
                                  isConflict
                                    ? 'border-[var(--danger)] bg-[var(--danger-bg)] text-[var(--danger)]'
                                    : guruChipColor(item.guruNama)
                                }`}
                              >
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  title={
                                    isConflict
                                      ? `BENTROK: ${conflictMap.get(item.id)?.join(' ')}`
                                      : `${item.kelas} • ${item.mapel} (${item.guruNama})${
                                          mapelBeda ? ` — mapel akun guru: ${guruMapel}` : ''
                                        }`
                                  }
                                  className="calendar-chip min-w-0 flex-1 px-2 py-1 text-left"
                                >
                                  <div className="flex items-center justify-between gap-1 font-semibold">
                                    <span className="truncate">
                                      {item.kelas} • {item.mapel}
                                    </span>
                                    {isConflict ? (
                                      <Warning size={12} weight="fill" className="shrink-0" aria-hidden="true" />
                                    ) : null}
                                  </div>
                                  <div className="truncate text-[10px] opacity-85">
                                    {item.guruNama}
                                  </div>
                                  {mapelBeda ? (
                                    <div className="mt-0.5 truncate text-[9px] font-bold text-fern-950">
                                      Mapel ≠ mapel akun
                                    </div>
                                  ) : null}
                                </div>
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex shrink-0 items-stretch"
                                >
                                  <TableRowActions
                                    compact
                                    label={`Aksi jadwal ${item.hari} ${item.kelas} ${item.mapel}`}
                                    triggerClassName="calendar-chip h-full w-7 rounded-none border-0 border-l border-current/15 bg-transparent text-current hover:bg-fern-900/5 aria-expanded:bg-fern-900/10"
                                    actions={[
                                      {
                                        label: 'Edit',
                                        icon: <PencilSimple size={15} aria-hidden="true" />,
                                        onSelect: () => openEdit(item),
                                      },
                                      {
                                        label: 'Hapus',
                                        danger: true,
                                        disabled: delMut.isPending,
                                        icon:
                                          delMut.isPending && delMut.variables === item.id ? (
                                            <CircleNotch size={15} weight="bold" className="animate-spin" aria-hidden="true" />
                                          ) : (
                                            <Trash size={15} aria-hidden="true" />
                                          ),
                                        onSelect: async () => {
                                          const yakin = await confirm({
                                            title: 'Hapus jadwal?',
                                            description: `${item.hari} (${item.kelas} - ${item.mapel}) akan dihapus dari jadwal mengajar.`,
                                          });
                                          if (yakin) {
                                            delMut.mutate(item.id);
                                          }
                                        },
                                      },
                                    ]}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      </div>

      <ModalDialog
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          resetForm();
        }}
        title={editingId !== null ? 'Edit Jadwal Mengajar' : 'Tambah Jadwal Mengajar'}
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setFormErr('');
            if (selectedSlots.length === 0) {
              setFormErr('Pilih minimal 1 Jam Pelajaran Ke-.');
              return;
            }
            if (liveConflicts.length > 0) {
              setFormErr(liveConflicts[0]!.message);
              return;
            }
            saveMut.mutate();
          }}
          className="space-y-4"
        >
          {formErr ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger)]"
            >
              {formErr}
            </div>
          ) : null}
          {saveMut.error ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger)]"
            >
              {saveMut.error.message}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Nama Guru *</span>
              {teacherChoices.length > 0 ? (
                <select
                  required
                  value={form.guruNama}
                  onChange={(e) => {
                    const nextNama = e.target.value;
                    const acc = teacherAccounts.find((t) => t.nama === nextNama);
                    const nextMapel =
                      editingId === null &&
                      acc &&
                      mapelOptions.includes(acc.mapel)
                        ? acc.mapel
                        : form.mapel;
                    setForm({ ...form, guruNama: nextNama, mapel: nextMapel });
                  }}
                  className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
                >
                  <option value="">Pilih Guru *</option>
                  {teacherChoices.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  required
                  placeholder="Nama Guru *"
                  value={form.guruNama}
                  onChange={(e) => setForm({ ...form, guruNama: e.target.value })}
                  className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
                />
              )}
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Hari *</span>
              <select
                value={form.hari}
                onChange={(e) => setForm({ ...form, hari: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
              >
                {HARI_OPTIONS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Kelas *</span>
              <select
                required
                value={form.kelas}
                onChange={(e) => setForm({ ...form, kelas: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
              >
                <option value="">Pilih Kelas *</option>
                {kelasChoices.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Mata Pelajaran *</span>
              <select
                value={form.mapel}
                onChange={(e) => setForm({ ...form, mapel: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
              >
                {mapelChoices.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {mapelMismatch ? (
            <p
              role="status"
              className="rounded-xl border border-fern-300 bg-fern-50 p-3 text-xs text-fern-900"
            >
              Mapel akun {form.guruNama} adalah <strong>{teacherMapel}</strong>, tetapi jadwal ini memakai{' '}
              <strong>{form.mapel}</strong>. RPE menghitung JP dari mapel akun, jadi samakan dulu bila ini
              bukan jadwal tambahan.
            </p>
          ) : null}

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-[var(--text-muted)]">
              Jam Pelajaran Ke- (Anti Bentrok) *
            </legend>
            <div className="grid grid-cols-5 gap-2">
              {JAM_SLOTS.map((slot) => {
                const checked = selectedSlots.includes(slot);
                const conflictReason = slotConflictReasons.get(slot);
                const blocked = Boolean(conflictReason) && !checked;
                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={blocked || Boolean(conflictReason)}
                    aria-pressed={checked}
                    title={
                      conflictReason
                        ? `Bentrok: ${conflictReason}`
                        : `Pilih Jam ke-${slot}`
                    }
                    onClick={() => toggleSlot(slot)}
                    className={`min-h-[40px] rounded-xl px-2 text-xs font-medium transition-colors ${
                      checked && conflictReason
                        ? 'bg-[var(--danger-bg)] font-semibold text-[var(--danger)] cursor-not-allowed'
                        : checked
                          ? 'border border-[var(--primary)] bg-[var(--nav-active-bg)] font-semibold text-[var(--nav-active-text)] cursor-pointer'
                          : blocked
                            ? 'bg-[var(--danger-bg)]/50 text-[var(--danger)]/70 cursor-not-allowed'
                            : 'border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] cursor-pointer'
                    }`}
                  >
                    Jam {slot}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Dipilih: <span className="font-medium text-[var(--text)]">{formatJamSlots(selectedSlots) || '-'}</span>
            </p>
          </fieldset>

          {liveConflicts.length > 0 ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] p-3 text-xs text-[var(--danger)] space-y-1"
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <Warning size={15} weight="fill" aria-hidden="true" />
                <span>Jadwal Bentrok Terdeteksi</span>
              </div>
              {liveConflicts.map((c, idx) => (
                <p key={idx}>{c.message}</p>
              ))}
            </div>
          ) : null}

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Keterangan</span>
            <input
              placeholder="Contoh: Lab Komputer / Ruang Kelas VII-A"
              value={form.keterangan}
              onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {editingId !== null ? (
              <button
                type="button"
                disabled={delMut.isPending || saveMut.isPending}
                onClick={async () => {
                  const yakin = await confirm({
                    title: 'Hapus jadwal?',
                    description: `${form.hari} (${form.kelas} - ${form.mapel}) akan dihapus dari jadwal mengajar.`,
                  });
                  if (yakin) {
                    delMut.mutate(editingId);
                  }
                }}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-[20px] border border-[var(--danger)]/40 px-4 text-sm font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
              >
                <Trash size={15} aria-hidden="true" />
                <span>{delMut.isPending ? 'Menghapus...' : 'Hapus Jadwal'}</span>
              </button>
            ) : (
              <span />
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  resetForm();
                }}
                className="min-h-[46px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saveMut.isPending || delMut.isPending || liveConflicts.length > 0}
                className="min-h-[46px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-50 cursor-pointer"
              >
                {saveMut.isPending ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={jamModalOpen}
        onClose={() => setJamModalOpen(false)}
        title="Atur Jam Belajar"
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setJamErr('');
            const items: JamBelajarItem[] = [];
            for (const hari of HARI_OPTIONS) {
              const entry = jamForm[hari] ?? {
                masuk: JAM_DEFAULT.masuk,
                pulang: JAM_DEFAULT.pulang,
              };
              if (!/^\d{2}:\d{2}$/.test(entry.masuk) || !/^\d{2}:\d{2}$/.test(entry.pulang)) {
                setJamErr(`Jam masuk dan pulang hari ${hari} belum lengkap.`);
                return;
              }
              if (entry.pulang <= entry.masuk) {
                setJamErr(`Jam pulang hari ${hari} harus lebih dari jam masuk.`);
                return;
              }
              items.push({ hari, jamMasuk: entry.masuk, jamPulang: entry.pulang });
            }
            jamSaveMut.mutate(items);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-[3.5rem_1fr_1fr] items-center gap-2">
            <span className="text-[13px] font-normal text-[var(--text-muted)]">Hari</span>
            <span className="text-[13px] font-normal text-[var(--text-muted)]">Masuk</span>
            <span className="text-[13px] font-normal text-[var(--text-muted)]">Pulang</span>
            {HARI_OPTIONS.map((hari) => {
              const entry = jamForm[hari] ?? {
                masuk: JAM_DEFAULT.masuk,
                pulang: JAM_DEFAULT.pulang,
              };
              return (
                <div key={hari} className="col-span-3 grid grid-cols-[3.5rem_1fr_1fr] items-center gap-2">
                  <span className="text-xs font-semibold">{hari}</span>
                  <input
                    type="time"
                    required
                    aria-label={`Jam masuk ${hari}`}
                    value={entry.masuk}
                    onChange={(e) =>
                      setJamForm((prev) => ({
                        ...prev,
                        [hari]: { ...entry, masuk: e.target.value },
                      }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2 text-xs"
                  />
                  <input
                    type="time"
                    required
                    aria-label={`Jam pulang ${hari}`}
                    value={entry.pulang}
                    onChange={(e) =>
                      setJamForm((prev) => ({
                        ...prev,
                        [hari]: { ...entry, pulang: e.target.value },
                      }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2 text-xs"
                  />
                </div>
              );
            })}
          </div>

          {jamErr ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger)]"
            >
              {jamErr}
            </div>
          ) : null}
          {jamSaveMut.error ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger)]"
            >
              {jamSaveMut.error.message}
            </div>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setJamModalOpen(false)}
              className="min-h-[46px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={jamSaveMut.isPending}
              className="min-h-[46px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              {jamSaveMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

