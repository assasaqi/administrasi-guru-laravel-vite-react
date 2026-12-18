import {
  KELAS_OPTIONS,
  MAPEL_OPTIONS,
  PENDIDIKAN_GURU_OPTIONS,
  USER_ROLE_LABELS,
  parseJamSlots,
  type DaftarGuruInput,
  type DaftarGuruItem,
  type GuruAccountItem,
  type SiswaInput,
  type SiswaItem,
  type UserRole,
  type UserSession,
} from '@madrasah/shared';
import {
  CircleNotch,
  Copy,
  DownloadSimple,
  Eye,
  EyeSlash,
  FileXls,
  Key,
  PencilSimple,
  Plus,
  Printer,
  Trash,
  UploadSimple,
  UserCircle,
} from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { useMemo, useState, type FormEvent } from 'react';
import { AdminJadwalView } from '../components/AdminJadwalView';
import {
  MuridAlumniView,
  MuridNaikKelasView,
  MuridPindahKelasView,
  ProfilMadrasahView,
} from '../components/AdminMuridLifecycleViews';
import { useConfirm } from '../components/ConfirmDialog';
import { DataTable } from '../components/DataTable';
import { DatePickerInput } from '../components/DatePickerInput';
import { FileUploadField } from '../components/FileUploadField';
import {
  LembagaKelasView,
  LembagaMapelView,
  LembagaPengaturanView,
} from '../components/LembagaViews';
import { ModalDialog } from '../components/ModalDialog';
import { SettingsView } from '../components/PelaksanaanModules';
import { KalenderView } from '../components/PerencanaanModules';
import { TableRowActions } from '../components/TableRowActions';
import { api } from '../lib/api';
import { copyTsv, downloadCsv } from '../lib/csv';
import { useLembagaProfil } from '../lib/useLembagaData';
import {
  parseGuruCsv,
  parseSiswaCsv,
  TEMPLATE_GURU_HEADERS,
  TEMPLATE_SISWA_HEADERS,
} from '../lib/csvImport';

export type AdminTab =
  | 'ringkasan'
  | 'profil_madrasah'
  | 'akun'
  | 'guru'
  | 'murid'
  | 'murid_pindah_kelas'
  | 'murid_naik_kelas'
  | 'murid_alumni'
  | 'kalender'
  | 'jadwal'
  | 'lembaga_pengaturan'
  | 'lembaga_mapel'
  | 'lembaga_kelas'
  | 'pengaturan';

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function formatTanggalIndo(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return isoDate;
  const monthIdx = Number(m[2]) - 1;
  return `${m[3]} ${BULAN_ID[monthIdx] ?? m[2]} ${m[1]}`;
}

function formatWaktuLogin(value: string): string {
  const date = new Date(value.trim().replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminWorkspace({
  user,
  tab,
  onLogout,
}: {
  user: UserSession;
  tab: AdminTab;
  onLogout: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { tahunPelajaranAktif, semesterAktif } = useLembagaProfil();

  const statsQuery = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => api.adminDashboard(),
  });
  const loginLogsQuery = useQuery({
    queryKey: ['admin', 'login-logs'],
    queryFn: () => api.loginLogs(10),
    refetchInterval: 60_000,
  });
  const guruQuery = useQuery({
    queryKey: ['admin', 'guru'],
    queryFn: () => api.listGuru(),
  });
  const daftarGuruQuery = useQuery({
    queryKey: ['admin', 'daftar-guru'],
    queryFn: () => api.listDaftarGuru(),
  });
  const siswaQuery = useQuery({
    queryKey: ['admin', 'siswa'],
    queryFn: () => api.listSiswa(),
  });
  const jadwalQuery = useQuery({
    queryKey: ['jadwal'],
    queryFn: () => api.listJadwal(),
  });
  const kelasQuery = useQuery({
    queryKey: ['admin', 'lembaga', 'kelas'],
    queryFn: () => api.listLembagaKelas(),
  });

  const [guruModalOpen, setGuruModalOpen] = useState(false);
  const [editingGuruId, setEditingGuruId] = useState<number | null>(null);
  const [copyAkunSuccess, setCopyAkunSuccess] = useState(false);
  const [showAkunPassword, setShowAkunPassword] = useState(false);
  const [guruForm, setGuruForm] = useState({
    username: '',
    password: '',
    nama: '',
    mapel: 'Semua Mapel',
    role: 'admin' as UserRole,
    status: 'Aktif' as 'Aktif' | 'Nonaktif',
  });

  const [daftarGuruModalOpen, setDaftarGuruModalOpen] = useState(false);
  const [uploadGuruModalOpen, setUploadGuruModalOpen] = useState(false);
  const [uploadPreviewRows, setUploadPreviewRows] = useState<DaftarGuruInput[]>([]);
  const [uploadStatusMsg, setUploadStatusMsg] = useState('');
  const [copySuccess, setCopySuccess] = useState(false);
  const [editingDaftarGuruId, setEditingDaftarGuruId] = useState<number | null>(null);
  const [generatedPasswordNotice, setGeneratedPasswordNotice] = useState<{
    nama: string;
    username: string;
    password: string;
  } | null>(null);
  const [daftarGuruForm, setDaftarGuruForm] = useState({
    nuptkNik: '',
    nip: '',
    nama: '',
    jk: '' as '' | 'L' | 'P',
    pendidikan: '',
    tempatLahir: '',
    tanggalLahir: '',
    waliKelas: '',
    fotoUrl: '',
    password: '',
  });

  const [siswaTingkatFilter, setSiswaTingkatFilter] = useState<'' | 'VII' | 'VIII' | 'IX'>('');
  const [siswaKelasFilter, setSiswaKelasFilter] = useState('');
  const [copySiswaSuccess, setCopySiswaSuccess] = useState(false);
  const [siswaModalOpen, setSiswaModalOpen] = useState(false);
  const [uploadSiswaModalOpen, setUploadSiswaModalOpen] = useState(false);
  const [uploadSiswaPreviewRows, setUploadSiswaPreviewRows] = useState<SiswaInput[]>([]);
  const [uploadSiswaStatusMsg, setUploadSiswaStatusMsg] = useState('');
  const [editingSiswaId, setEditingSiswaId] = useState<number | null>(null);
  const [siswaForm, setSiswaForm] = useState({
    kelas: KELAS_OPTIONS[0] as string,
    nis: '',
    nisn: '',
    nama: '',
    jk: 'L' as 'L' | 'P',
    tempatLahir: '',
    tanggalLahir: '',
    fotoUrl: '',
    status: 'Aktif' as 'Aktif' | 'Mutasi' | 'Alumni',
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin'] });
    void queryClient.invalidateQueries({ queryKey: ['jadwal'] });
    void queryClient.invalidateQueries({ queryKey: ['siswa'] });
  };

  const resetGuruForm = () => {
    setEditingGuruId(null);
    setGuruForm({
      username: '',
      password: '',
      nama: '',
      mapel: 'Semua Mapel',
      role: 'admin',
      status: 'Aktif',
    });
  };

  const resetDaftarGuruForm = () => {
    setEditingDaftarGuruId(null);
    setDaftarGuruForm({
      nuptkNik: '',
      nip: '',
      nama: '',
      jk: '',
      pendidikan: '',
      tempatLahir: '',
      tanggalLahir: '',
      waliKelas: '',
      fotoUrl: '',
      password: '',
    });
  };

  const resetSiswaForm = () => {
    setEditingSiswaId(null);
    setSiswaForm({
      kelas: siswaKelasFilter || kelasChoices[0] || KELAS_OPTIONS[0],
      nis: '',
      nisn: '',
      nama: '',
      jk: 'L',
      tempatLahir: '',
      tanggalLahir: '',
      fotoUrl: '',
      status: 'Aktif',
    });
  };

  const addGuru = useMutation({
    mutationFn: () =>
      editingGuruId !== null
        ? api.updateGuru(editingGuruId, guruForm)
        : api.createGuru(guruForm),
    onSuccess: () => {
      setGuruModalOpen(false);
      resetGuruForm();
      invalidateAll();
    },
  });
  const delGuru = useMutation({
    mutationFn: (id: number) => api.deleteGuru(id),
    onSuccess: invalidateAll,
  });

  const addDaftarGuru = useMutation({
    mutationFn: () =>
      editingDaftarGuruId !== null
        ? api.updateDaftarGuru(editingDaftarGuruId, daftarGuruForm)
        : api.createDaftarGuru(daftarGuruForm),
    onSuccess: (res) => {
      if ('generatedPassword' in res && typeof res.generatedPassword === 'string' && res.generatedPassword) {
        setGeneratedPasswordNotice({
          nama: daftarGuruForm.nama,
          username:
            'username' in res && typeof res.username === 'string' && res.username
              ? res.username
              : daftarGuruForm.nuptkNik.trim().toLowerCase(),
          password: res.generatedPassword,
        });
      }
      setDaftarGuruModalOpen(false);
      resetDaftarGuruForm();
      invalidateAll();
    },
  });
  const delDaftarGuru = useMutation({
    mutationFn: (id: number) => api.deleteDaftarGuru(id),
    onSuccess: invalidateAll,
  });
  const resetDaftarGuruPassMut = useMutation({
    mutationFn: (guru: DaftarGuruItem) => api.resetDaftarGuruPassword(guru.id),
    onSuccess: (res, guru) => {
      setGeneratedPasswordNotice({
        nama: guru.nama,
        username: res.username || guru.nuptkNik.trim().toLowerCase(),
        password: res.generatedPassword,
      });
      invalidateAll();
    },
  });
  const importDaftarGuruMut = useMutation({
    mutationFn: (rows: DaftarGuruInput[]) => api.importDaftarGuru(rows),
    onSuccess: (res) => {
      setUploadStatusMsg(res.message);
      setUploadPreviewRows([]);
      invalidateAll();
    },
  });
  const importSiswaMut = useMutation({
    mutationFn: (rows: SiswaInput[]) => api.importSiswa(rows),
    onSuccess: (res) => {
      setUploadSiswaStatusMsg(res.message);
      setUploadSiswaPreviewRows([]);
      invalidateAll();
    },
  });

  const addSiswa = useMutation({
    mutationFn: () =>
      editingSiswaId !== null
        ? api.updateSiswa(editingSiswaId, siswaForm)
        : api.createSiswa(siswaForm),
    onSuccess: () => {
      setSiswaModalOpen(false);
      resetSiswaForm();
      invalidateAll();
    },
  });
  const delSiswa = useMutation({
    mutationFn: (id: number) => api.deleteSiswa(id),
    onSuccess: invalidateAll,
  });

  const openAddGuru = () => {
    addGuru.reset();
    resetGuruForm();
    setGuruModalOpen(true);
  };

  const openEditGuru = (acc: GuruAccountItem) => {
    addGuru.reset();
    setEditingGuruId(acc.id);
    setGuruForm({
      username: acc.username,
      password: '',
      nama: acc.nama,
      mapel: acc.mapel || '-',
      role: acc.role,
      status: acc.status,
    });
    setGuruModalOpen(true);
  };

  const openAddDaftarGuru = () => {
    addDaftarGuru.reset();
    resetDaftarGuruForm();
    setDaftarGuruModalOpen(true);
  };

  const openEditDaftarGuru = (g: DaftarGuruItem) => {
    addDaftarGuru.reset();
    setEditingDaftarGuruId(g.id);
    setDaftarGuruForm({
      nuptkNik: g.nuptkNik || '',
      nip: g.nip === '-' ? '' : g.nip,
      nama: g.nama,
      jk: g.jk || '',
      pendidikan: g.pendidikan || '',
      tempatLahir: g.tempatLahir || '',
      tanggalLahir: g.tanggalLahir || '',
      waliKelas: g.waliKelas || '',
      fotoUrl: g.fotoUrl || '',
      password: '',
    });
    setDaftarGuruModalOpen(true);
  };

  const openAddSiswa = () => {
    addSiswa.reset();
    resetSiswaForm();
    setSiswaModalOpen(true);
  };

  const openEditSiswa = (s: SiswaItem) => {
    addSiswa.reset();
    setEditingSiswaId(s.id);
    setSiswaForm({
      kelas: s.kelas,
      nis: s.nis === '-' ? '' : s.nis,
      nisn: s.nisn || '',
      nama: s.nama,
      jk: s.jk,
      tempatLahir: s.tempatLahir || '',
      tanggalLahir: s.tanggalLahir || '',
      fotoUrl: s.fotoUrl || '',
      status: s.status || 'Aktif',
    });
    setSiswaModalOpen(true);
  };

  const guruList = guruQuery.data?.items ?? [];
  const adminAccountList = useMemo(
    () => guruList.filter((u) => u.role === 'admin'),
    [guruList],
  );
  const daftarGuruList = daftarGuruQuery.data?.items ?? [];
  const siswaList = siswaQuery.data?.items ?? [];

  const jtmByTeacher = useMemo(() => {
    const map = new Map<string, number>();
    for (const j of jadwalQuery.data?.items ?? []) {
      const key = j.guruNama.trim().toLowerCase();
      map.set(key, (map.get(key) ?? 0) + parseJamSlots(j.jamKe).length);
    }
    return map;
  }, [jadwalQuery.data?.items]);

  const formatTtlGuru = (g: DaftarGuruItem) => {
    const tgl = g.tanggalLahir ? formatTanggalIndo(g.tanggalLahir) : '';
    return [g.tempatLahir, tgl].filter(Boolean).join(', ');
  };

  const handleDownloadTemplateSiswa = () => {
    downloadCsv('template-upload-siswa.csv', [...TEMPLATE_SISWA_HEADERS], []);
  };

  const handleCopyAkun = () => {
    const header = ['No', 'Username', 'Nama', 'Peran', 'Status'];
    const lines = adminAccountList.map((u, i) => [
      String(i + 1),
      u.username,
      u.nama,
      USER_ROLE_LABELS[u.role],
      u.status,
    ]);
    void copyTsv(header, lines).then((ok) => {
      if (!ok) return;
      setCopyAkunSuccess(true);
      setTimeout(() => setCopyAkunSuccess(false), 2000);
    });
  };

  const handleExportExcelAkun = () => {
    const header = ['No', 'Username', 'Nama', 'Peran', 'Status'];
    const lines = adminAccountList.map((u, i) => [
      String(i + 1),
      u.username,
      u.nama,
      USER_ROLE_LABELS[u.role],
      u.status,
    ]);
    downloadCsv('admin-aplikasi.csv', header, lines);
  };

  const handleCopyGuru = () => {
    const header = ['No', 'NIK/NUPTK', 'Nama', 'Pendidikan', 'Wali Kelas', 'JTM', 'Status'];
    const lines = daftarGuruList.map((g, i) => [
      String(i + 1),
      g.nuptkNik || '-',
      g.nama,
      g.pendidikan || '-',
      g.waliKelas || '-',
      String(jtmByTeacher.get(g.nama.trim().toLowerCase()) ?? 0),
      g.status,
    ]);
    void copyTsv(header, lines).then((ok) => {
      if (!ok) return;
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    });
  };

  const handleExportExcelGuru = () => {
    const header = ['No', 'NIK/NUPTK', 'NIP', 'Nama', 'Pendidikan', 'Wali Kelas', 'JTM', 'Status'];
    const lines = daftarGuruList.map((g, i) => [
      String(i + 1),
      g.nuptkNik || '-',
      g.nip || '-',
      g.nama,
      g.pendidikan || '-',
      g.waliKelas || '-',
      String(jtmByTeacher.get(g.nama.trim().toLowerCase()) ?? 0),
      g.status,
    ]);
    downloadCsv('data-guru.csv', header, lines);
  };

  const handleDownloadTemplateGuru = () => {
    downloadCsv('template-upload-guru.csv', [...TEMPLATE_GURU_HEADERS], []);
  };

  const kelasChoices = useMemo(() => {
    const items = kelasQuery.data?.items ?? [];
    if (items.length > 0) return items.map((k) => k.nama);
    return [...KELAS_OPTIONS];
  }, [kelasQuery.data?.items]);

  const kelasFilterOptions = useMemo(() => {
    if (!siswaTingkatFilter) return kelasChoices;
    return kelasChoices.filter((k) => {
      if (siswaTingkatFilter === 'VII') return k.startsWith('VII') && !k.startsWith('VIII');
      if (siswaTingkatFilter === 'VIII') return k.startsWith('VIII');
      return k.startsWith('IX');
    });
  }, [kelasChoices, siswaTingkatFilter]);

  const filteredSiswa = useMemo(
    () =>
      siswaList.filter((s) => {
        if (s.status === 'Alumni') return false;
        if (siswaTingkatFilter) {
          const matchTingkat =
            siswaTingkatFilter === 'VII'
              ? s.kelas.startsWith('VII') && !s.kelas.startsWith('VIII')
              : siswaTingkatFilter === 'VIII'
                ? s.kelas.startsWith('VIII')
                : s.kelas.startsWith('IX');
          if (!matchTingkat) return false;
        }
        if (siswaKelasFilter && s.kelas !== siswaKelasFilter) return false;
        return true;
      }),
    [siswaList, siswaTingkatFilter, siswaKelasFilter],
  );

  const formatTtlSiswa = (s: SiswaItem) => {
    const tgl = s.tanggalLahir ? formatTanggalIndo(s.tanggalLahir) : '';
    return [s.tempatLahir, tgl].filter(Boolean).join(', ');
  };

  const handleCopySiswa = () => {
    const header = ['No', 'NIS', 'NISN', 'Nama', 'Status'];
    const lines = filteredSiswa.map((s, i) => [
      String(i + 1),
      s.nis || '-',
      s.nisn || '-',
      s.nama,
      s.status,
    ]);
    void copyTsv(header, lines).then((ok) => {
      if (!ok) return;
      setCopySiswaSuccess(true);
      setTimeout(() => setCopySiswaSuccess(false), 2000);
    });
  };

  const handleExportExcelSiswa = () => {
    const header = ['No', 'Kelas', 'NIS', 'NISN', 'Nama', 'Status'];
    const lines = filteredSiswa.map((s, i) => [
      String(i + 1),
      s.kelas,
      s.nis || '-',
      s.nisn || '-',
      s.nama,
      s.status,
    ]);
    downloadCsv('data-siswa.csv', header, lines);
  };

  const guruCols = useMemo<ColumnDef<GuruAccountItem, unknown>[]>(
    () => [
      {
        id: 'no',
        header: 'No',
        enableSorting: false,
        cell: ({ row }) => row.index + 1,
      },
      {
        id: 'foto',
        header: 'Foto',
        enableSorting: false,
        cell: () => (
          <span
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-fern-100 text-fern-600"
            aria-hidden="true"
          >
            <UserCircle size={26} weight="fill" />
          </span>
        ),
      },
      { accessorKey: 'username', header: 'Username' },
      { accessorKey: 'nama', header: 'Nama' },
      {
        accessorKey: 'role',
        header: 'Peran',
        cell: ({ row }) => (
          <span className="text-xs font-semibold text-[var(--text)]">
            {USER_ROLE_LABELS[row.original.role]}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span
            className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${
              row.original.status === 'Aktif'
                ? 'bg-[var(--success-bg)] text-[var(--success)]'
                : 'bg-[var(--danger-bg)] text-[var(--danger)]'
            }`}
          >
            {row.original.status}
          </span>
        ),
      },
      {
        id: 'aksi',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <TableRowActions
            label={`Aksi akun ${row.original.username}`}
            actions={[
              {
                label: 'Edit',
                icon: <PencilSimple size={15} aria-hidden="true" />,
                onSelect: () => {
                  setShowAkunPassword(false);
                  openEditGuru(row.original);
                },
              },
              {
                label: 'Hapus',
                danger: true,
                disabled: delGuru.isPending,
                icon:
                  delGuru.isPending && delGuru.variables === row.original.id ? (
                    <CircleNotch size={15} weight="bold" className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash size={15} aria-hidden="true" />
                  ),
                onSelect: async () => {
                  const yakin = await confirm({
                    title: 'Hapus akun guru?',
                    description: `Akun login "${row.original.username}" akan dihapus permanen.`,
                  });
                  if (yakin) {
                    delGuru.mutate(row.original.id);
                  }
                },
              },
            ]}
          >
            <button
              type="button"
              onClick={() => {
                setShowAkunPassword(false);
                openEditGuru(row.original);
              }}
              aria-label={`Edit akun ${row.original.username}`}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[var(--primary)] px-2.5 text-xs font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <PencilSimple size={13} aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const yakin = await confirm({
                  title: 'Hapus akun guru?',
                  description: `Akun login "${row.original.username}" akan dihapus permanen.`,
                });
                if (yakin) {
                  delGuru.mutate(row.original.id);
                }
              }}
              aria-label={`Hapus akun ${row.original.username}`}
              title="Hapus akun"
              disabled={delGuru.isPending}
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-md border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
            >
              {delGuru.isPending && delGuru.variables === row.original.id ? (
                <CircleNotch size={14} weight="bold" className="animate-spin" aria-hidden="true" />
              ) : (
                <Trash size={14} aria-hidden="true" />
              )}
            </button>
          </TableRowActions>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [delGuru],
  );

  const daftarGuruCols = useMemo<ColumnDef<DaftarGuruItem, unknown>[]>(
    () => [
      {
        id: 'no',
        header: 'No',
        enableSorting: false,
        cell: ({ row }) => row.index + 1,
      },
      {
        id: 'foto',
        header: 'Foto',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.fotoUrl ? (
            <img
              src={row.original.fotoUrl}
              alt={row.original.nama}
              width={36}
              height={36}
              loading="lazy"
              className="h-9 w-9 rounded-full object-cover border border-[var(--border-subtle)]"
            />
          ) : (
            <span
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-fern-100 text-fern-600"
              aria-hidden="true"
            >
              <UserCircle size={26} weight="fill" />
            </span>
          ),
      },
      {
        accessorKey: 'nuptkNik',
        header: 'NIK/NUPTK',
        cell: ({ row }) => row.original.nuptkNik || '-',
      },
      {
        accessorKey: 'nama',
        header: 'Nama',
        cell: ({ row }) => row.original.nama,
      },
      {
        accessorKey: 'pendidikan',
        header: 'Pendidikan',
        cell: ({ row }) => row.original.pendidikan || '-',
      },
      {
        accessorKey: 'waliKelas',
        header: 'Wali Kelas',
        cell: ({ row }) => row.original.waliKelas || '',
      },
      {
        id: 'jtm',
        header: 'JTM',
        accessorFn: (r) => jtmByTeacher.get(r.nama.trim().toLowerCase()) ?? 0,
        cell: ({ row }) => jtmByTeacher.get(row.original.nama.trim().toLowerCase()) ?? 0,
      },
      {
        id: 'aksi',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <TableRowActions
            label={`Aksi guru ${row.original.nama}`}
            actions={[
              {
                label: 'Edit',
                icon: <PencilSimple size={15} aria-hidden="true" />,
                onSelect: () => openEditDaftarGuru(row.original),
              },
              {
                label: 'Reset Password',
                disabled: resetDaftarGuruPassMut.isPending,
                icon: <Key size={15} aria-hidden="true" />,
                onSelect: async () => {
                  const yakin = await confirm({
                    title: 'Reset password akun guru?',
                    description: `Password baru acak akan dibuat untuk "${row.original.nama}" (${row.original.nuptkNik}).`,
                    confirmLabel: 'Ya, Reset Password',
                  });
                  if (yakin) {
                    resetDaftarGuruPassMut.mutate(row.original);
                  }
                },
              },
              {
                label: 'Hapus',
                danger: true,
                disabled: delDaftarGuru.isPending,
                icon:
                  delDaftarGuru.isPending && delDaftarGuru.variables === row.original.id ? (
                    <CircleNotch size={15} weight="bold" className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash size={15} aria-hidden="true" />
                  ),
                onSelect: async () => {
                  const yakin = await confirm({
                    title: 'Hapus data guru?',
                    description: `Guru "${row.original.nama}" beserta akun loginnya akan dihapus.`,
                  });
                  if (yakin) {
                    delDaftarGuru.mutate(row.original.id);
                  }
                },
              },
            ]}
          >
            <button
              type="button"
              onClick={() => openEditDaftarGuru(row.original)}
              aria-label={`Edit guru ${row.original.nama}`}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[var(--primary)] px-2.5 text-xs font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <PencilSimple size={13} aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const yakin = await confirm({
                  title: 'Hapus data guru?',
                  description: `Guru "${row.original.nama}" beserta akun loginnya akan dihapus.`,
                });
                if (yakin) {
                  delDaftarGuru.mutate(row.original.id);
                }
              }}
              aria-label={`Hapus guru ${row.original.nama}`}
              title="Hapus guru"
              disabled={delDaftarGuru.isPending}
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-md border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
            >
              {delDaftarGuru.isPending && delDaftarGuru.variables === row.original.id ? (
                <CircleNotch size={14} weight="bold" className="animate-spin" aria-hidden="true" />
              ) : (
                <Trash size={14} aria-hidden="true" />
              )}
            </button>
          </TableRowActions>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [delDaftarGuru, jtmByTeacher, resetDaftarGuruPassMut],
  );

  const siswaCols = useMemo<ColumnDef<SiswaItem, unknown>[]>(
    () => [
      {
        id: 'no',
        header: 'No',
        enableSorting: false,
        cell: ({ row }) => row.index + 1,
      },
      {
        id: 'foto',
        header: 'Foto',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.fotoUrl ? (
            <img
              src={row.original.fotoUrl}
              alt={row.original.nama}
              width={36}
              height={36}
              loading="lazy"
              className="h-9 w-9 rounded-full object-cover border border-[var(--border-subtle)]"
            />
          ) : (
            <span
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-fern-100 text-fern-600"
              aria-hidden="true"
            >
              <UserCircle size={26} weight="fill" />
            </span>
          ),
      },
      {
        accessorKey: 'nis',
        header: 'NIS',
        cell: ({ row }) => row.original.nis || '-',
      },
      {
        accessorKey: 'nisn',
        header: 'NISN',
        cell: ({ row }) => row.original.nisn || '-',
      },
      { accessorKey: 'nama', header: 'Nama' },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => row.original.status,
      },
      {
        id: 'aksi',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <TableRowActions
            label={`Aksi siswa ${row.original.nama}`}
            actions={[
              {
                label: 'Edit',
                icon: <PencilSimple size={15} aria-hidden="true" />,
                onSelect: () => openEditSiswa(row.original),
              },
              {
                label: 'Hapus',
                danger: true,
                disabled: delSiswa.isPending,
                icon:
                  delSiswa.isPending && delSiswa.variables === row.original.id ? (
                    <CircleNotch size={15} weight="bold" className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash size={15} aria-hidden="true" />
                  ),
                onSelect: async () => {
                  const yakin = await confirm({
                    title: 'Hapus data siswa?',
                    description: `Data siswa "${row.original.nama}" akan dihapus.`,
                  });
                  if (yakin) {
                    delSiswa.mutate(row.original.id);
                  }
                },
              },
            ]}
          >
            <button
              type="button"
              onClick={() => openEditSiswa(row.original)}
              aria-label={`Edit siswa ${row.original.nama}`}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[var(--primary)] px-2.5 text-xs font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <PencilSimple size={13} aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const yakin = await confirm({
                  title: 'Hapus data siswa?',
                  description: `Data siswa "${row.original.nama}" akan dihapus.`,
                });
                if (yakin) {
                  delSiswa.mutate(row.original.id);
                }
              }}
              aria-label={`Hapus siswa ${row.original.nama}`}
              disabled={delSiswa.isPending}
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-md border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
            >
              {delSiswa.isPending && delSiswa.variables === row.original.id ? (
                <CircleNotch size={14} weight="bold" className="animate-spin" aria-hidden="true" />
              ) : (
                <Trash size={14} aria-hidden="true" />
              )}
            </button>
          </TableRowActions>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [delSiswa],
  );

  const stats = statsQuery.data?.stats;

  const submitForm = (e: FormEvent, fn: () => void) => {
    e.preventDefault();
    fn();
  };

  if (tab === 'profil_madrasah') {
    return <ProfilMadrasahView />;
  }

  if (tab === 'murid_pindah_kelas') {
    return <MuridPindahKelasView />;
  }

  if (tab === 'murid_naik_kelas') {
    return <MuridNaikKelasView />;
  }

  if (tab === 'murid_alumni') {
    return <MuridAlumniView />;
  }

  if (tab === 'kalender') {
    return <KalenderView canManage user={user} />;
  }

  if (tab === 'jadwal') {
    return (
      <AdminJadwalView
        jadwalList={jadwalQuery.data?.items ?? []}
        guruList={guruList}
        daftarGuruList={daftarGuruList}
      />
    );
  }

  if (tab === 'lembaga_pengaturan') {
    return <LembagaPengaturanView />;
  }

  if (tab === 'lembaga_mapel') {
    return <LembagaMapelView />;
  }

  if (tab === 'lembaga_kelas') {
    return <LembagaKelasView />;
  }

  if (tab === 'pengaturan') {
    return <SettingsView user={user} onLogout={onLogout} />;
  }

  return (
    <div className="space-y-6">
      {tab === 'ringkasan' ? (
        <div className="space-y-6">
          <div>
            <h1 className="text-[13px] font-medium">Beranda Admin — {user.nama}</h1>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {[
              { label: 'Akun Pengguna', value: stats?.guru ?? 0, target: 'akun' as AdminTab },
              { label: 'Data Guru', value: stats?.daftarGuru ?? 0, target: 'guru' as AdminTab },
              { label: 'Data Murid', value: stats?.siswa ?? 0, target: 'murid' as AdminTab },
              { label: 'Agenda Kalender', value: stats?.kalender ?? 0, target: 'kalender' as AdminTab },
              { label: 'Mengajar', value: stats?.jadwal ?? 0, target: 'jadwal' as AdminTab },
            ].map((card) => (
              <button
                key={card.label}
                type="button"
                onClick={() => void navigate({ to: '/admin', search: { tab: card.target } })}
                className="text-left rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-2 shadow-[var(--shadow)] hover:border-[var(--primary)] transition-colors cursor-pointer sm:rounded-2xl sm:p-4"
              >
                <div className="text-[9px] leading-tight text-[var(--text-muted)] sm:text-xs">{card.label}</div>
                <div className="mt-0.5 text-base font-semibold text-[var(--primary)] sm:mt-1 sm:text-2xl">{card.value}</div>
              </button>
            ))}
          </div>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Log Login Pengguna</h2>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label="Log Login Pengguna"
              className="table-wrapper rounded-xl border border-[var(--border-subtle)]"
            >
              <table className="w-full text-left text-xs sm:min-w-[520px]">
                <thead className="bg-[var(--surface-muted)] text-[13px] font-normal text-[var(--text-muted)]">
                  <tr>
                    <th scope="col" className="px-3 py-2">Pengguna</th>
                    <th scope="col" className="hidden px-3 py-2 sm:table-cell">Peran</th>
                    <th scope="col" className="px-3 py-2">Waktu Login</th>
                    <th scope="col" className="hidden px-3 py-2 sm:table-cell">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {loginLogsQuery.isPending ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center text-[var(--text-muted)]">
                        Memuat riwayat login...
                      </td>
                    </tr>
                  ) : loginLogsQuery.data && loginLogsQuery.data.items.length > 0 ? (
                    loginLogsQuery.data.items.map((log) => (
                      <tr key={log.id}>
                        <td className="px-3 py-2">
                          <div className="font-medium text-[var(--text)]">{log.nama}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            <span className="sm:hidden">{USER_ROLE_LABELS[log.role]} · </span>
                            {log.username}
                          </div>
                        </td>
                        <td className="hidden px-3 py-2 text-[var(--text-muted)] sm:table-cell">
                          {USER_ROLE_LABELS[log.role]}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-[var(--text-muted)]">
                          {formatWaktuLogin(log.loggedInAt)}
                        </td>
                        <td className="hidden px-3 py-2 sm:table-cell">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-medium ${
                              log.loggedOutAt
                                ? 'bg-[var(--nav-hover-bg)] text-[var(--text-muted)]'
                                : 'bg-[var(--success-bg)] text-[var(--success)]'
                            }`}
                          >
                            {log.loggedOutAt ? 'Selesai' : 'Masih login'}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center text-[var(--text-muted)]">
                        Belum ada riwayat login.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

      {tab === 'akun' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
              <div>
                <h1 className="text-[13px] font-medium">Admin Aplikasi</h1>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAkunPassword(false);
                  openAddGuru();
                }}
                className="btn-add inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer no-print"
              >
                <Plus size={16} weight="bold" aria-hidden="true" />
                <span className="max-sm:sr-only">Tambah</span>
              </button>
            </div>

            <DataTable
              data={adminAccountList}
              columns={guruCols}
              searchPlaceholder="Cari username atau nama..."
              emptyMessage="Belum ada akun admin tersimpan."
              pageSizeOptions={[10, 25, 50, 100]}
              toolbarLeft={
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleCopyAkun}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                  >
                    <Copy size={14} aria-hidden="true" />
                    <span>{copyAkunSuccess ? 'Disalin!' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                  >
                    <Printer size={14} aria-hidden="true" />
                    <span>Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportExcelAkun}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                  >
                    <FileXls size={14} aria-hidden="true" />
                    <span>Excel</span>
                  </button>
                </div>
              }
            />
          </div>

          <ModalDialog
            open={guruModalOpen}
            onClose={() => {
              setGuruModalOpen(false);
              resetGuruForm();
            }}
            title={editingGuruId !== null ? 'Edit Akun Admin' : 'Tambah Akun Admin'}
          >
            <form
              onSubmit={(e) => submitForm(e, () => addGuru.mutate())}
              className="space-y-4"
            >
              {addGuru.error ? (
                <p className="text-sm text-[var(--danger)]">{addGuru.error.message}</p>
              ) : null}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-muted)]">Username *</span>
                  <input
                    required
                    name="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="Contoh: admin2"
                    value={guruForm.username}
                    onChange={(e) => setGuruForm({ ...guruForm, username: e.target.value })}
                    className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-muted)]">
                    {editingGuruId !== null ? 'Password Baru (Opsional)' : 'Password (Min 6 Karakter) *'}
                  </span>
                  <div className="relative flex items-center">
                    <input
                      required={editingGuruId === null}
                      type={showAkunPassword ? 'text' : 'password'}
                      name="new-password"
                      autoComplete="new-password"
                      minLength={editingGuruId === null ? 6 : undefined}
                      placeholder={editingGuruId !== null ? 'Kosongkan jika tidak diubah' : 'Minimal 6 karakter'}
                      value={guruForm.password}
                      onChange={(e) => setGuruForm({ ...guruForm, password: e.target.value })}
                      className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] pl-3 pr-10 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAkunPassword((v) => !v)}
                      aria-label={showAkunPassword ? 'Sembunyikan password' : 'Lihat password'}
                      aria-pressed={showAkunPassword}
                      className="absolute right-2 inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text)] cursor-pointer"
                    >
                      {showAkunPassword ? (
                        <EyeSlash size={16} aria-hidden="true" />
                      ) : (
                        <Eye size={16} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </label>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-muted)]">Nama Lengkap *</span>
                  <input
                    required
                    autoComplete="name"
                    placeholder="Nama lengkap admin"
                    value={guruForm.nama}
                    onChange={(e) => setGuruForm({ ...guruForm, nama: e.target.value })}
                    className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-muted)]">Status Akun *</span>
                  <select
                    value={guruForm.status}
                    onChange={(e) =>
                      setGuruForm({ ...guruForm, status: e.target.value as 'Aktif' | 'Nonaktif' })
                    }
                    className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Nonaktif">Nonaktif</option>
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setGuruModalOpen(false);
                    resetGuruForm();
                  }}
                  className="min-h-[46px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={addGuru.isPending}
                  className="min-h-[46px] rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
                >
                  {addGuru.isPending
                    ? 'Menyimpan...'
                    : editingGuruId !== null
                      ? 'Perbarui Akun'
                      : 'Simpan Akun'}
                </button>
              </div>
            </form>
          </ModalDialog>
        </div>
      ) : null}

      {tab === 'guru' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
              <div>
                <h1 className="text-[13px] font-medium">Data Guru</h1>
              </div>
              <div className="flex flex-wrap items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={openAddDaftarGuru}
                  className="btn-add inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
                >
                  <Plus size={16} weight="bold" aria-hidden="true" />
                  <span className="max-sm:sr-only">Tambah</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUploadStatusMsg('');
                    setUploadPreviewRows([]);
                    setUploadGuruModalOpen(true);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[var(--danger)] px-4 text-sm font-medium text-white hover:opacity-90 cursor-pointer"
                >
                  <UploadSimple size={16} weight="bold" aria-hidden="true" />
                  <span>Upload Guru</span>
                </button>
              </div>
            </div>

            {generatedPasswordNotice ? (
              <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[var(--success)]/30 bg-[var(--success-bg)] px-4 py-3 text-center text-sm text-[var(--success)]">
                <span>
                  Akun guru <strong>{generatedPasswordNotice.nama}</strong> siap digunakan — Username:{' '}
                  <code className="font-mono font-semibold">{generatedPasswordNotice.username}</code> ·
                  Password:{' '}
                  <code className="font-mono font-semibold">{generatedPasswordNotice.password}</code>
                </span>
                <button
                  type="button"
                  onClick={() => setGeneratedPasswordNotice(null)}
                  className="text-xs font-semibold underline cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            ) : null}

            <DataTable
              data={daftarGuruList}
              columns={daftarGuruCols}
              searchPlaceholder="Cari NIK/NUPTK atau nama..."
              emptyMessage="Belum ada data guru tersimpan."
              pageSizeOptions={[10, 25, 50, 100]}
              toolbarLeft={
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleCopyGuru}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                  >
                    <Copy size={14} aria-hidden="true" />
                    <span>{copySuccess ? 'Disalin!' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                  >
                    <Printer size={14} aria-hidden="true" />
                    <span>Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportExcelGuru}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                  >
                    <FileXls size={14} aria-hidden="true" />
                    <span>Excel</span>
                  </button>
                </div>
              }
            />
          </div>

          <ModalDialog
            open={daftarGuruModalOpen}
            onClose={() => {
              setDaftarGuruModalOpen(false);
              resetDaftarGuruForm();
            }}
            title={editingDaftarGuruId !== null ? 'Edit Guru' : 'Tambah Guru'}
          >
            <form
              onSubmit={(e) => submitForm(e, () => addDaftarGuru.mutate())}
              className="space-y-4"
            >
              {addDaftarGuru.error ? (
                <p className="text-sm text-[var(--danger)]">{addDaftarGuru.error.message}</p>
              ) : null}

              <div className="space-y-3.5">
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-start sm:gap-4">
                  <label
                    htmlFor="guru-nuptk"
                    className="pt-2.5 text-sm font-medium text-[var(--text)]"
                  >
                    NUPTK/NIK *
                  </label>
                  <div>
                    <input
                      id="guru-nuptk"
                      required
                      minLength={3}
                      placeholder="Masukkan NUPTK atau NIK"
                      value={daftarGuruForm.nuptkNik}
                      onChange={(e) =>
                        setDaftarGuruForm({ ...daftarGuruForm, nuptkNik: e.target.value })
                      }
                      className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-start sm:gap-4">
                  <label
                    htmlFor="guru-nip"
                    className="pt-2.5 text-sm font-medium text-[var(--text)]"
                  >
                    NIP
                  </label>
                  <div>
                    <input
                      id="guru-nip"
                      inputMode="numeric"
                      placeholder="Masukkan NIP Guru"
                      value={daftarGuruForm.nip}
                      onChange={(e) => setDaftarGuruForm({ ...daftarGuruForm, nip: e.target.value })}
                      className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
                  <label
                    htmlFor="guru-nama"
                    className="text-sm font-medium text-[var(--text)]"
                  >
                    Nama
                  </label>
                  <input
                    id="guru-nama"
                    required
                    autoComplete="name"
                    placeholder="Masukkan Nama"
                    value={daftarGuruForm.nama}
                    onChange={(e) => setDaftarGuruForm({ ...daftarGuruForm, nama: e.target.value })}
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
                  <label
                    htmlFor="guru-jk"
                    className="text-sm font-medium text-[var(--text)]"
                  >
                    Jenis Kelamin
                  </label>
                  <select
                    id="guru-jk"
                    value={daftarGuruForm.jk}
                    onChange={(e) =>
                      setDaftarGuruForm({
                        ...daftarGuruForm,
                        jk: e.target.value as '' | 'L' | 'P',
                      })
                    }
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                  >
                    <option value="">-Pilih-</option>
                    <option value="L">Laki-laki</option>
                    <option value="P">Perempuan</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
                  <label
                    htmlFor="guru-pendidikan"
                    className="text-sm font-medium text-[var(--text)]"
                  >
                    Pendidikan
                  </label>
                  <select
                    id="guru-pendidikan"
                    value={daftarGuruForm.pendidikan}
                    onChange={(e) =>
                      setDaftarGuruForm({ ...daftarGuruForm, pendidikan: e.target.value })
                    }
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                  >
                    <option value="">-Pilih-</option>
                    {PENDIDIKAN_GURU_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
                  <label
                    htmlFor="guru-tempat-lahir"
                    className="text-sm font-medium text-[var(--text)]"
                  >
                    Tempat Lahir
                  </label>
                  <input
                    id="guru-tempat-lahir"
                    placeholder="Masukkan Tempat Lahir"
                    value={daftarGuruForm.tempatLahir}
                    onChange={(e) =>
                      setDaftarGuruForm({ ...daftarGuruForm, tempatLahir: e.target.value })
                    }
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
                  <label
                    htmlFor="guru-tanggal-lahir"
                    className="text-sm font-medium text-[var(--text)]"
                  >
                    Tanggal Lahir
                  </label>
                  <DatePickerInput
                    id="guru-tanggal-lahir"
                    value={daftarGuruForm.tanggalLahir}
                    onChange={(val) => setDaftarGuruForm({ ...daftarGuruForm, tanggalLahir: val })}
                    placeholder="Pilih tanggal lahir"
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-start sm:gap-4">
                  <label htmlFor="guru-foto-url" className="pt-2.5 text-sm font-medium text-[var(--text)]">
                    Foto Profil
                  </label>
                  <FileUploadField
                    id="guru-foto-url"
                    kind="foto"
                    value={daftarGuruForm.fotoUrl}
                    onChange={(url) => setDaftarGuruForm({ ...daftarGuruForm, fotoUrl: url })}
                  />
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-start sm:gap-4">
                  <label
                    htmlFor="guru-password"
                    className="pt-2.5 text-sm font-medium text-[var(--text)]"
                  >
                    Password
                  </label>
                  <div>
                    <input
                      id="guru-password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="Masukkan Password"
                      value={daftarGuruForm.password}
                      onChange={(e) =>
                        setDaftarGuruForm({ ...daftarGuruForm, password: e.target.value })
                      }
                      className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="-mx-4 flex flex-wrap justify-end gap-2 border-t border-[var(--border-subtle)] px-4 pt-3 sm:-mx-6 sm:px-6">
                <button
                  type="button"
                  onClick={() => {
                    setDaftarGuruModalOpen(false);
                    resetDaftarGuruForm();
                  }}
                  className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={addDaftarGuru.isPending}
                  className="min-h-[42px] rounded-xl bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
                >
                  {addDaftarGuru.isPending
                    ? 'Menyimpan...'
                    : editingDaftarGuruId !== null
                      ? 'Simpan Perubahan'
                      : 'Simpan'}
                </button>
              </div>
            </form>
          </ModalDialog>

          <ModalDialog
            open={uploadGuruModalOpen}
            onClose={() => setUploadGuruModalOpen(false)}
            title="Upload Guru (CSV / Excel)"
          >
            <div className="space-y-4">
              <div className="space-y-1.5 text-sm text-[var(--text-muted)]">
                <p>
                  Kolom wajib: <code className="font-mono text-xs">NUPTK/NIK</code> dan{' '}
                  <code className="font-mono text-xs">Nama</code>. Template hanya berisi baris kop;
                  isi baris data di bawahnya dan jangan ubah kop tersebut.
                </p>
                <p className="text-xs">
                  Urutan kop: NUPTK/NIK, NIP, Nama, JK (L/P), Pendidikan, Tempat Lahir, Tanggal
                  Lahir, Wali Kelas, Password. Tanggal Lahir memakai format{' '}
                  <code className="font-mono">YYYY-MM-DD</code> (contoh{' '}
                  <code className="font-mono">1985-05-10</code>), JK diisi <code className="font-mono">L</code>{' '}
                  atau <code className="font-mono">P</code>. Password boleh kosong (akan dibuatkan
                  otomatis). Di Excel, simpan NUPTK/NIK sebagai Teks agar tidak berubah menjadi
                  notasi ilmiah.
                </p>
              </div>

              <button
                type="button"
                onClick={handleDownloadTemplateGuru}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <DownloadSimple size={15} aria-hidden="true" />
                <span>Unduh Template CSV</span>
              </button>

              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-[var(--text-muted)]">Pilih File CSV</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      const text = typeof reader.result === 'string' ? reader.result : '';
                      const parsed = parseGuruCsv(text);
                      setUploadPreviewRows(parsed);
                      setUploadStatusMsg(
                        parsed.length > 0
                          ? `Siap mengimpor ${parsed.length} data guru.`
                          : 'Tidak ada baris valid ditemukan di file CSV.',
                      );
                    };
                    reader.readAsText(file);
                  }}
                  className="block w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-2 text-xs"
                />
              </label>

              {uploadStatusMsg ? (
                <p className="text-sm text-[var(--primary)]">{uploadStatusMsg}</p>
              ) : null}
              {importDaftarGuruMut.error ? (
                <p className="text-sm text-[var(--danger)]">{importDaftarGuruMut.error.message}</p>
              ) : null}

              <div className="-mx-4 flex flex-wrap justify-end gap-2 border-t border-[var(--border-subtle)] px-4 pt-3 sm:-mx-6 sm:px-6">
                <button
                  type="button"
                  onClick={() => setUploadGuruModalOpen(false)}
                  className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={uploadPreviewRows.length === 0 || importDaftarGuruMut.isPending}
                  onClick={() => importDaftarGuruMut.mutate(uploadPreviewRows)}
                  className="min-h-[42px] rounded-xl bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-50 cursor-pointer"
                >
                  {importDaftarGuruMut.isPending ? 'Mengimpor...' : 'Import Data Guru'}
                </button>
              </div>
            </div>
          </ModalDialog>
        </div>
      ) : null}

      {tab === 'murid' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
              <div className="space-y-1.5">
                <h1 className="text-[13px] font-medium">Data Siswa</h1>
                <span className="inline-flex min-h-[30px] items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text-muted)]">
                  Periode aktif: {tahunPelajaranAktif} · Semester {semesterAktif}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={openAddSiswa}
                  className="btn-add inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[var(--success)] px-4 text-sm font-medium text-white hover:opacity-90 cursor-pointer"
                >
                  <Plus size={16} weight="bold" aria-hidden="true" />
                  <span className="max-sm:sr-only">Tambah</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUploadSiswaStatusMsg('');
                    setUploadSiswaPreviewRows([]);
                    setUploadSiswaModalOpen(true);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[var(--danger)] px-4 text-sm font-medium text-white hover:opacity-90 cursor-pointer"
                >
                  <UploadSimple size={16} weight="bold" aria-hidden="true" />
                  <span>Upload Siswa</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportExcelSiswa}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
                >
                  <FileXls size={16} weight="bold" aria-hidden="true" />
                  <span>Export Siswa</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 no-print">
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-[var(--text-muted)]">Tingkat</span>
                <select
                  value={siswaTingkatFilter}
                  onChange={(e) => {
                    const nextTingkat = e.target.value as '' | 'VII' | 'VIII' | 'IX';
                    setSiswaTingkatFilter(nextTingkat);
                    setSiswaKelasFilter('');
                  }}
                  className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                >
                  <option value="">--Pilih--</option>
                  <option value="VII">VII</option>
                  <option value="VIII">VIII</option>
                  <option value="IX">IX</option>
                </select>
              </label>
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-[var(--text-muted)]">Kelas</span>
                <select
                  value={siswaKelasFilter}
                  onChange={(e) => setSiswaKelasFilter(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                >
                  <option value="">--Pilih--</option>
                  {kelasFilterOptions.map((kls) => (
                    <option key={kls} value={kls}>
                      {kls}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <DataTable
              data={filteredSiswa}
              columns={siswaCols}
              searchPlaceholder="Cari NIS, NISN, atau nama..."
              emptyMessage={`Belum ada data siswa untuk tahun pelajaran ${tahunPelajaranAktif} · Semester ${semesterAktif} pada filter ini.`}
              pageSizeOptions={[10, 25, 50, 100]}
              toolbarLeft={
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleCopySiswa}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                  >
                    <Copy size={14} aria-hidden="true" />
                    <span>{copySiswaSuccess ? 'Disalin!' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                  >
                    <Printer size={14} aria-hidden="true" />
                    <span>Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportExcelSiswa}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                  >
                    <FileXls size={14} aria-hidden="true" />
                    <span>Excel</span>
                  </button>
                </div>
              }
            />
          </div>

          <ModalDialog
            open={siswaModalOpen}
            onClose={() => {
              setSiswaModalOpen(false);
              resetSiswaForm();
            }}
            title={editingSiswaId !== null ? 'Edit Siswa' : 'Tambah Siswa'}
          >
            <form
              onSubmit={(e) => submitForm(e, () => addSiswa.mutate())}
              className="space-y-4"
            >
              {addSiswa.error ? (
                <p className="text-sm text-[var(--danger)]">{addSiswa.error.message}</p>
              ) : null}

              <div className="space-y-3.5">
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
                  <label htmlFor="siswa-kelas" className="text-sm font-medium text-[var(--text)]">
                    Kelas *
                  </label>
                  <select
                    id="siswa-kelas"
                    value={siswaForm.kelas}
                    onChange={(e) => setSiswaForm({ ...siswaForm, kelas: e.target.value })}
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                  >
                    {kelasChoices.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
                  <label htmlFor="siswa-nis" className="text-sm font-medium text-[var(--text)]">
                    NIS
                  </label>
                  <input
                    id="siswa-nis"
                    inputMode="numeric"
                    placeholder="Contoh: 260001"
                    value={siswaForm.nis}
                    onChange={(e) => setSiswaForm({ ...siswaForm, nis: e.target.value })}
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
                  <label htmlFor="siswa-nisn" className="text-sm font-medium text-[var(--text)]">
                    NISN
                  </label>
                  <input
                    id="siswa-nisn"
                    inputMode="numeric"
                    placeholder="Contoh: 3134507211"
                    value={siswaForm.nisn}
                    onChange={(e) => setSiswaForm({ ...siswaForm, nisn: e.target.value })}
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
                  <label htmlFor="siswa-nama" className="text-sm font-medium text-[var(--text)]">
                    Nama *
                  </label>
                  <input
                    id="siswa-nama"
                    required
                    autoComplete="name"
                    placeholder="Nama lengkap siswa"
                    value={siswaForm.nama}
                    onChange={(e) => setSiswaForm({ ...siswaForm, nama: e.target.value })}
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
                  <label htmlFor="siswa-jk" className="text-sm font-medium text-[var(--text)]">
                    Jenis Kelamin *
                  </label>
                  <select
                    id="siswa-jk"
                    value={siswaForm.jk}
                    onChange={(e) => setSiswaForm({ ...siswaForm, jk: e.target.value as 'L' | 'P' })}
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                  >
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
                  <label
                    htmlFor="siswa-tempat-lahir"
                    className="text-sm font-medium text-[var(--text)]"
                  >
                    Tempat Lahir
                  </label>
                  <input
                    id="siswa-tempat-lahir"
                    placeholder="Masukkan Tempat Lahir"
                    value={siswaForm.tempatLahir}
                    onChange={(e) => setSiswaForm({ ...siswaForm, tempatLahir: e.target.value })}
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
                  <label
                    htmlFor="siswa-tanggal-lahir"
                    className="text-sm font-medium text-[var(--text)]"
                  >
                    Tanggal Lahir
                  </label>
                  <DatePickerInput
                    id="siswa-tanggal-lahir"
                    value={siswaForm.tanggalLahir}
                    onChange={(val) => setSiswaForm({ ...siswaForm, tanggalLahir: val })}
                    placeholder="Pilih tanggal lahir"
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
                  <label htmlFor="siswa-status" className="text-sm font-medium text-[var(--text)]">
                    Status
                  </label>
                  <select
                    id="siswa-status"
                    value={siswaForm.status}
                    onChange={(e) =>
                      setSiswaForm({
                        ...siswaForm,
                        status: e.target.value as 'Aktif' | 'Mutasi' | 'Alumni',
                      })
                    }
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Mutasi">Mutasi</option>
                    <option value="Alumni">Alumni</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr] sm:items-start sm:gap-4">
                  <label htmlFor="siswa-foto-url" className="pt-2.5 text-sm font-medium text-[var(--text)]">
                    Foto Siswa
                  </label>
                  <FileUploadField
                    id="siswa-foto-url"
                    kind="foto"
                    value={siswaForm.fotoUrl}
                    onChange={(url) => setSiswaForm({ ...siswaForm, fotoUrl: url })}
                  />
                </div>
              </div>

              <div className="-mx-4 flex flex-wrap justify-end gap-2 border-t border-[var(--border-subtle)] px-4 pt-3 sm:-mx-6 sm:px-6">
                <button
                  type="button"
                  onClick={() => {
                    setSiswaModalOpen(false);
                    resetSiswaForm();
                  }}
                  className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={addSiswa.isPending}
                  className="min-h-[42px] rounded-xl bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
                >
                  {addSiswa.isPending ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </ModalDialog>

          <ModalDialog
            open={uploadSiswaModalOpen}
            onClose={() => setUploadSiswaModalOpen(false)}
            title="Upload Siswa (CSV / Excel)"
          >
            <div className="space-y-4">
              <div className="space-y-1.5 text-sm text-[var(--text-muted)]">
                <p>
                  Kolom wajib: <code className="font-mono text-xs">Kelas</code> dan{' '}
                  <code className="font-mono text-xs">Nama</code>. Template hanya berisi baris kop;
                  isi baris data di bawahnya dan jangan ubah kop tersebut.
                </p>
                <p className="text-xs">
                  Urutan kop: Kelas, NIS, NISN, Nama, JK (L/P), Tempat Lahir, Tanggal Lahir, Status.
                  Tanggal Lahir memakai format <code className="font-mono">YYYY-MM-DD</code> (contoh{' '}
                  <code className="font-mono">2014-03-15</code>), JK diisi <code className="font-mono">L</code>{' '}
                  atau <code className="font-mono">P</code>, Status diisi Aktif / Mutasi / Alumni.
                  Di Excel, simpan NIS dan NISN sebagai Teks agar tidak berubah menjadi notasi
                  ilmiah.
                </p>
              </div>

              <button
                type="button"
                onClick={handleDownloadTemplateSiswa}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <DownloadSimple size={15} aria-hidden="true" />
                <span>Unduh Template CSV</span>
              </button>

              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-[var(--text-muted)]">Pilih File CSV</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      const text = typeof reader.result === 'string' ? reader.result : '';
                      const parsed = parseSiswaCsv(text);
                      setUploadSiswaPreviewRows(parsed);
                      setUploadSiswaStatusMsg(
                        parsed.length > 0
                          ? `Siap mengimpor ${parsed.length} data siswa.`
                          : 'Tidak ada baris valid ditemukan di file CSV.',
                      );
                    };
                    reader.readAsText(file);
                  }}
                  className="block w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-2 text-xs"
                />
              </label>

              {uploadSiswaStatusMsg ? (
                <p className="text-sm text-[var(--primary)]">{uploadSiswaStatusMsg}</p>
              ) : null}
              {importSiswaMut.error ? (
                <p className="text-sm text-[var(--danger)]">{importSiswaMut.error.message}</p>
              ) : null}

              <div className="-mx-4 flex flex-wrap justify-end gap-2 border-t border-[var(--border-subtle)] px-4 pt-3 sm:-mx-6 sm:px-6">
                <button
                  type="button"
                  onClick={() => setUploadSiswaModalOpen(false)}
                  className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={uploadSiswaPreviewRows.length === 0 || importSiswaMut.isPending}
                  onClick={() => importSiswaMut.mutate(uploadSiswaPreviewRows)}
                  className="min-h-[42px] rounded-xl bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-50 cursor-pointer"
                >
                  {importSiswaMut.isPending ? 'Mengimpor...' : 'Import Data Siswa'}
                </button>
              </div>
            </div>
          </ModalDialog>
        </div>
      ) : null}
    </div>
  );
}

