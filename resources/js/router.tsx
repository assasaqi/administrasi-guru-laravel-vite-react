import {
  ArrowsLeftRight,
  BookOpen,
  Buildings,
  Calendar,
  CalendarCheck,
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  ChalkboardTeacher,
  CheckSquare,
  ClipboardText,
  FileText,
  Gear,
  GraduationCap,
  House,
  List,
  NotePencil,
  Path,
  SignOut,
  Student,
  TrendUp,
  UsersThree,
  X,
} from '@phosphor-icons/react';
import type { UserSession } from '@madrasah/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  redirect,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router';
import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from './lib/api';
import { LIGHT_DISMISS_PROPS, useDialogLightDismiss } from './lib/dialog';
import { AUTH_STALE_TIME, queryClient } from './lib/queryClient';
import type { AdminTab } from './routes/AdminWorkspace';
import type { GuruPageId } from './routes/GuruWorkspace';

const LoginPage = lazy(() =>
  import('./routes/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const GuruWorkspace = lazy(() =>
  import('./routes/GuruWorkspace').then((m) => ({ default: m.GuruWorkspace })),
);
const AdminWorkspace = lazy(() =>
  import('./routes/AdminWorkspace').then((m) => ({ default: m.AdminWorkspace })),
);

const VALID_PAGES = new Set<GuruPageId>([
  'home',
  'profil',
  'kalender',
  'rpe',
  'prota',
  'prosem',
  'atp',
  'modul',
  'kktp',
  'jadwal',
  'jurnal',
  'presensi',
  'bahan',
  'lkpd',
  'kisi_soal',
  'daftar_nilai',
  'analisis_penilaian',
  'remedial_pengayaan',
  'bimbingan_rdm',
  'wali_kelas',
  'settings',
]);

function parsePage(raw: unknown): GuruPageId {
  if (typeof raw === 'string' && VALID_PAGES.has(raw as GuruPageId)) {
    return raw as GuruPageId;
  }
  return 'home';
}

const VALID_ADMIN_TABS = new Set<AdminTab>([
  'ringkasan',
  'profil_madrasah',
  'akun',
  'guru',
  'murid',
  'murid_pindah_kelas',
  'murid_naik_kelas',
  'murid_alumni',
  'kalender',
  'jadwal',
  'lembaga_pengaturan',
  'lembaga_mapel',
  'lembaga_kelas',
  'pengaturan',
]);

function parseAdminTab(raw: unknown): AdminTab {
  if (typeof raw === 'string' && VALID_ADMIN_TABS.has(raw as AdminTab)) {
    return raw as AdminTab;
  }
  return 'ringkasan';
}

type NavItem = {
  page: GuruPageId;
  label: string;
  icon: typeof House;
  iconTone: string;
};

const HOME_ITEM: NavItem = {
  page: 'home',
  label: 'Dashboard',
  icon: House,
  iconTone: 'bg-fern-100 text-fern-600',
};

const PROFIL_GURU_ITEM: NavItem = {
  page: 'profil',
  label: 'Profil Guru',
  icon: ChalkboardTeacher,
  iconTone: 'bg-fern-100 text-fern-700',
};

const WALI_KELAS_ITEM: NavItem = {
  page: 'wali_kelas',
  label: 'Wali Kelas',
  icon: GraduationCap,
  iconTone: 'bg-fern-200 text-fern-700',
};

const PERENCANAAN_ITEMS: NavItem[] = [
  {
    page: 'kalender',
    label: 'Kalender Pendidikan Madrasah',
    icon: Calendar,
    iconTone: 'bg-fern-200 text-fern-700',
  },
  {
    page: 'rpe',
    label: 'Rincian Pekan Efektif',
    icon: CalendarCheck,
    iconTone: 'bg-fern-100 text-fern-600',
  },
  {
    page: 'prota',
    label: 'Program Tahunan',
    icon: FileText,
    iconTone: 'bg-fern-200 text-fern-800',
  },
  {
    page: 'prosem',
    label: 'Program Semester',
    icon: FileText,
    iconTone: 'bg-fern-100 text-fern-700',
  },
  {
    page: 'atp',
    label: 'CP & Alur Tujuan (ATP)',
    icon: Path,
    iconTone: 'bg-fern-200 text-fern-700',
  },
  {
    page: 'modul',
    label: 'Modul Ajar / RPP',
    icon: BookOpen,
    iconTone: 'bg-fern-100 text-fern-700',
  },
  {
    page: 'kktp',
    label: 'Kriteria Ketercapaian (KKTP)',
    icon: CheckSquare,
    iconTone: 'bg-fern-100 text-fern-600',
  },
];

const PELAKSANAAN_ITEMS: NavItem[] = [
  {
    page: 'jadwal',
    label: 'Jadwal Mengajar Guru',
    icon: CalendarCheck,
    iconTone: 'bg-fern-200 text-fern-800',
  },
  {
    page: 'jurnal',
    label: 'Jurnal Mengajar Harian',
    icon: NotePencil,
    iconTone: 'bg-fern-100 text-fern-600',
  },
  {
    page: 'presensi',
    label: 'Daftar Hadir Siswa',
    icon: UsersThree,
    iconTone: 'bg-fern-200 text-fern-700',
  },
  {
    page: 'bahan',
    label: 'Bahan Ajar / Materi',
    icon: BookOpen,
    iconTone: 'bg-fern-100 text-fern-700',
  },
  {
    page: 'lkpd',
    label: 'LKPD Peserta Didik',
    icon: ClipboardText,
    iconTone: 'bg-fern-200 text-fern-800',
  },
];

const PENILAIAN_ITEMS: NavItem[] = [
  {
    page: 'kisi_soal',
    label: 'Kisi-Kisi & Bank Soal',
    icon: ClipboardText,
    iconTone: 'bg-fern-200 text-fern-700',
  },
  {
    page: 'daftar_nilai',
    label: 'Daftar Nilai (Buku Nilai)',
    icon: FileText,
    iconTone: 'bg-fern-200 text-fern-700',
  },
  {
    page: 'analisis_penilaian',
    label: 'Analisis Hasil Penilaian',
    icon: TrendUp,
    iconTone: 'bg-fern-200 text-fern-700',
  },
  {
    page: 'remedial_pengayaan',
    label: 'Program Remedial & Pengayaan',
    icon: CheckSquare,
    iconTone: 'bg-fern-200 text-fern-700',
  },
  {
    page: 'bimbingan_rdm',
    label: 'Catatan Bimbingan & RDM',
    icon: GraduationCap,
    iconTone: 'bg-fern-200 text-fern-700',
  },
];

const PERENCANAAN_PAGES = new Set<GuruPageId>(PERENCANAAN_ITEMS.map((item) => item.page));
const PELAKSANAAN_PAGES = new Set<GuruPageId>(PELAKSANAAN_ITEMS.map((item) => item.page));
const PENILAIAN_PAGES = new Set<GuruPageId>(PENILAIAN_ITEMS.map((item) => item.page));

type AdminNavItem = {
  tab: AdminTab;
  label: string;
  icon: typeof House;
  iconTone: string;
};

const ADMIN_HOME_ITEM: AdminNavItem = {
  tab: 'ringkasan',
  label: 'Dashboard',
  icon: House,
  iconTone: 'bg-fern-100 text-fern-600',
};

const ADMIN_PROFIL_ITEM: AdminNavItem = {
  tab: 'profil_madrasah',
  label: 'Profil Madrasah',
  icon: Buildings,
  iconTone: 'bg-fern-100 text-fern-700',
};

const ADMIN_AKUN_ITEM: AdminNavItem = {
  tab: 'akun',
  label: 'Admin Aplikasi',
  icon: UsersThree,
  iconTone: 'bg-fern-200 text-fern-800',
};

const ADMIN_GURU_ITEMS: AdminNavItem[] = [
  {
    tab: 'guru',
    label: 'Data Guru',
    icon: ChalkboardTeacher,
    iconTone: 'bg-fern-100 text-fern-700',
  },
  {
    tab: 'jadwal',
    label: 'Mengajar',
    icon: CalendarCheck,
    iconTone: 'bg-fern-200 text-fern-800',
  },
];

const ADMIN_MURID_ITEMS: AdminNavItem[] = [
  {
    tab: 'murid',
    label: 'Data Murid',
    icon: Student,
    iconTone: 'bg-fern-100 text-fern-600',
  },
  {
    tab: 'murid_pindah_kelas',
    label: 'Riwayat Murid',
    icon: ArrowsLeftRight,
    iconTone: 'bg-fern-100 text-fern-600',
  },
  {
    tab: 'murid_naik_kelas',
    label: 'Naik Kelas',
    icon: TrendUp,
    iconTone: 'bg-fern-100 text-fern-600',
  },
  {
    tab: 'murid_alumni',
    label: 'Data Alumni',
    icon: GraduationCap,
    iconTone: 'bg-fern-100 text-fern-600',
  },
];

const ADMIN_LEMBAGA_ITEMS: AdminNavItem[] = [
  {
    tab: 'lembaga_pengaturan',
    label: 'Pengaturan',
    icon: Gear,
    iconTone: 'bg-fern-200 text-fern-700',
  },
  {
    tab: 'lembaga_mapel',
    label: 'Mata Pelajaran',
    icon: BookOpen,
    iconTone: 'bg-fern-200 text-fern-700',
  },
  {
    tab: 'lembaga_kelas',
    label: 'Kelas',
    icon: Buildings,
    iconTone: 'bg-fern-200 text-fern-700',
  },
  {
    tab: 'kalender',
    label: 'Kalender Pendidikan',
    icon: Calendar,
    iconTone: 'bg-fern-200 text-fern-700',
  },
];

const GURU_PAGE_TITLES: Record<GuruPageId, string> = {
  home: 'Dashboard',
  profil: 'Profil Guru',
  kalender: 'Kalender Pendidikan Madrasah',
  rpe: 'Rincian Pekan Efektif',
  prota: 'Program Tahunan',
  prosem: 'Program Semester',
  atp: 'CP & Alur Tujuan (ATP)',
  modul: 'Modul Ajar / RPP',
  kktp: 'Kriteria Ketercapaian (KKTP)',
  jadwal: 'Jadwal Mengajar Guru',
  jurnal: 'Jurnal Mengajar Harian',
  presensi: 'Daftar Hadir Siswa',
  bahan: 'Bahan Ajar / Materi',
  lkpd: 'LKPD Peserta Didik',
  kisi_soal: 'Kisi-Kisi & Bank Soal',
  daftar_nilai: 'Daftar Nilai',
  analisis_penilaian: 'Analisis Hasil Penilaian',
  remedial_pengayaan: 'Program Remedial & Pengayaan',
  bimbingan_rdm: 'Catatan Bimbingan & RDM',
  wali_kelas: 'Wali Kelas',
  settings: 'Pengaturan',
};

const ADMIN_TAB_TITLES: Record<AdminTab, string> = {
  ringkasan: 'Dashboard Admin',
  profil_madrasah: 'Profil Madrasah',
  akun: 'Admin Aplikasi',
  guru: 'Data Guru',
  murid: 'Data Murid',
  murid_pindah_kelas: 'Riwayat Murid',
  murid_naik_kelas: 'Naik Kelas',
  murid_alumni: 'Data Alumni',
  kalender: 'Kalender Pendidikan',
  jadwal: 'Jadwal Mengajar',
  lembaga_pengaturan: 'Pengaturan',
  lembaga_mapel: 'Mata Pelajaran',
  lembaga_kelas: 'Data Kelas',
  pengaturan: 'Pengaturan',
};

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches,
  );

  useEffect(() => {
    const mql = window.matchMedia(query);
    const handleChange = () => setMatches(mql.matches);
    handleChange();
    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }, [query]);

  return matches;
}

const navLinkClasses = (active: boolean, expanded: boolean, hideIcon: boolean) => {
  if (!expanded) {
    return `mx-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-xl p-0 transition-colors ${
      active
        ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] ring-2 ring-[var(--primary)]/25'
        : 'text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)]'
    }`;
  }

  return `flex min-h-[40px] w-full items-center gap-2.5 rounded-xl py-2 text-[13px] transition-colors ${
    active
      ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] font-semibold'
      : 'text-[var(--text-muted)] font-medium hover:bg-[var(--nav-hover-bg)]'
  } ${hideIcon ? 'px-3 pl-10' : 'px-2.5'}`;
};

interface NavLinkItemProps {
  item: NavItem;
  currentPath: string;
  currentPage: GuruPageId;
  expanded: boolean;
  hideIcon?: boolean;
}

function NavLinkItem({ item, currentPath, currentPage, expanded, hideIcon = false }: NavLinkItemProps) {
  const Icon = item.icon;
  const active = currentPath === '/' && currentPage === item.page;
  return (
    <Link
      to="/"
      search={{ page: item.page }}
      title={expanded ? undefined : item.label}
      aria-label={expanded ? undefined : item.label}
      className={navLinkClasses(active, expanded, hideIcon)}
    >
      {!hideIcon || !expanded ? (
        <span
          className={`inline-flex shrink-0 items-center justify-center ring-1 ring-black/5 ${
            expanded ? 'h-7 w-7 rounded-lg' : 'h-8 w-8 rounded-lg'
          } ${item.iconTone}`}
          aria-hidden="true"
        >
          <Icon size={expanded ? 17 : 19} weight="duotone" />
        </span>
      ) : null}
      {expanded ? <span>{item.label}</span> : null}
    </Link>
  );
}

function AdminNavLinkItem({
  item,
  currentPath,
  currentAdminTab,
  expanded,
  hideIcon = false,
}: {
  item: AdminNavItem;
  currentPath: string;
  currentAdminTab: AdminTab;
  expanded: boolean;
  hideIcon?: boolean;
}) {
  const Icon = item.icon;
  const active = currentPath === '/admin' && currentAdminTab === item.tab;
  return (
    <Link
      to="/admin"
      search={{ tab: item.tab }}
      title={expanded ? undefined : item.label}
      aria-label={expanded ? undefined : item.label}
      className={navLinkClasses(active, expanded, hideIcon)}
    >
      {!hideIcon || !expanded ? (
        <span
          className={`inline-flex shrink-0 items-center justify-center ring-1 ring-black/5 ${
            expanded ? 'h-7 w-7 rounded-lg' : 'h-8 w-8 rounded-lg'
          } ${item.iconTone}`}
          aria-hidden="true"
        >
          <Icon size={expanded ? 17 : 19} weight="duotone" />
        </span>
      ) : null}
      {expanded ? <span>{item.label}</span> : null}
    </Link>
  );
}

interface SidebarGroupProps {
  label: string;
  icon: typeof House;
  iconTone: string;
  expanded: boolean;
  open: boolean;
  active: boolean;
  onToggle: () => void;
  children: ReactNode;
  collapsedChildren: ReactNode;
}

/** Kelompok menu sidebar yang bisa dibuka-tutup saat melebar dan menampilkan ikon langsung saat ringkas. */
function SidebarGroup({
  label,
  icon: Icon,
  iconTone,
  expanded,
  open,
  active,
  onToggle,
  children,
  collapsedChildren,
}: SidebarGroupProps) {
  if (!expanded) {
    return <>{collapsedChildren}</>;
  }

  return (
    <div className="space-y-0.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`flex min-h-[40px] w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-colors cursor-pointer ${
          active
            ? 'font-semibold text-[var(--primary)] hover:bg-[var(--nav-hover-bg)]'
            : 'font-medium text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)]'
        }`}
      >
        <span className="flex items-center gap-2.5">
          <span
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-black/5 ${iconTone}`}
            aria-hidden="true"
          >
            <Icon size={17} weight="duotone" />
          </span>
          <span>{label}</span>
        </span>
        {open ? <CaretUp size={14} aria-hidden="true" /> : <CaretDown size={14} aria-hidden="true" />}
      </button>
      {open ? <div className="space-y-0.5">{children}</div> : null}
    </div>
  );
}

interface SidebarContentProps {
  user: UserSession;
  currentPath: string;
  currentPage: GuruPageId;
  currentAdminTab: AdminTab;
  expanded: boolean;
  adminGuruOpen: boolean;
  adminLembagaOpen: boolean;
  adminMuridOpen: boolean;
  perencanaanOpen: boolean;
  pelaksanaanOpen: boolean;
  penilaianOpen: boolean;
  onToggleAdminGuru: () => void;
  onToggleAdminLembaga: () => void;
  onToggleAdminMurid: () => void;
  onTogglePerencanaan: () => void;
  onTogglePelaksanaan: () => void;
  onTogglePenilaian: () => void;
  onToggleExpanded?: () => void;
}

function SidebarContent({
  user,
  currentPath,
  currentPage,
  currentAdminTab,
  expanded,
  adminGuruOpen,
  adminLembagaOpen,
  adminMuridOpen,
  perencanaanOpen,
  pelaksanaanOpen,
  penilaianOpen,
  onToggleAdminGuru,
  onToggleAdminLembaga,
  onToggleAdminMurid,
  onTogglePerencanaan,
  onTogglePelaksanaan,
  onTogglePenilaian,
  onToggleExpanded,
}: SidebarContentProps) {
  const navItem = (item: NavItem, hideIcon = false) => (
    <NavLinkItem
      key={item.page}
      item={item}
      currentPath={currentPath}
      currentPage={currentPage}
      expanded={expanded}
      hideIcon={hideIcon}
    />
  );

  const adminNavItem = (item: AdminNavItem, hideIcon = false) => (
    <AdminNavLinkItem
      key={item.tab}
      item={item}
      currentPath={currentPath}
      currentAdminTab={currentAdminTab}
      expanded={expanded}
      hideIcon={hideIcon}
    />
  );

  const sectionDivider = expanded ? '-mx-3 px-3' : '-mx-1.5 px-1.5';

  return (
    <div className="flex flex-1 flex-col">
      <nav aria-label="Menu utama" className="flex-1">
        {user.role === 'admin' ? (
        <>
          <div className="space-y-0.5">
            {adminNavItem(ADMIN_HOME_ITEM)}
            {adminNavItem(ADMIN_PROFIL_ITEM)}
          </div>

          <div className={`${sectionDivider} mt-2 pt-2 border-t border-[var(--border-subtle)] space-y-0.5`}>
            {expanded ? (
              <div className="px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)]">
                Pengaturan
              </div>
            ) : null}

            <SidebarGroup
              label="Lembaga"
              icon={Buildings}
              iconTone="bg-fern-200 text-fern-700"
              expanded={expanded}
              open={adminLembagaOpen}
              active={
                currentPath === '/admin' &&
                (currentAdminTab === 'lembaga_pengaturan' ||
                  currentAdminTab === 'lembaga_mapel' ||
                  currentAdminTab === 'lembaga_kelas' ||
                  currentAdminTab === 'kalender')
              }
              onToggle={onToggleAdminLembaga}
              collapsedChildren={ADMIN_LEMBAGA_ITEMS.map((item) => adminNavItem(item))}
            >
              {ADMIN_LEMBAGA_ITEMS.map((item) => adminNavItem(item, true))}
            </SidebarGroup>

            <SidebarGroup
              label="Guru"
              icon={ChalkboardTeacher}
              iconTone="bg-fern-100 text-fern-700"
              expanded={expanded}
              open={adminGuruOpen}
              active={
                currentPath === '/admin' &&
                (currentAdminTab === 'guru' || currentAdminTab === 'jadwal')
              }
              onToggle={onToggleAdminGuru}
              collapsedChildren={ADMIN_GURU_ITEMS.map((item) => adminNavItem(item))}
            >
              {ADMIN_GURU_ITEMS.map((item) => adminNavItem(item, true))}
            </SidebarGroup>

            <SidebarGroup
              label="Murid"
              icon={Student}
              iconTone="bg-fern-100 text-fern-600"
              expanded={expanded}
              open={adminMuridOpen}
              active={
                currentPath === '/admin' &&
                (currentAdminTab === 'murid' ||
                  currentAdminTab === 'murid_pindah_kelas' ||
                  currentAdminTab === 'murid_naik_kelas' ||
                  currentAdminTab === 'murid_alumni')
              }
              onToggle={onToggleAdminMurid}
              collapsedChildren={ADMIN_MURID_ITEMS.map((item) => adminNavItem(item))}
            >
              {ADMIN_MURID_ITEMS.map((item) => adminNavItem(item, true))}
            </SidebarGroup>
          </div>
          <div className={`${sectionDivider} mt-2 pt-2 border-t border-[var(--border-subtle)] space-y-0.5`}>
            {expanded ? (
              <div className="px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)]">
                Administrasi
              </div>
            ) : null}
            {adminNavItem(ADMIN_AKUN_ITEM)}
          </div>
        </>
      ) : (
        <>
          <div className="space-y-0.5">
            {navItem(HOME_ITEM)}
            {navItem(PROFIL_GURU_ITEM)}
            {(user.kelasBinaan?.length ?? 0) > 0 ? navItem(WALI_KELAS_ITEM) : null}
          </div>

          <div className={`${sectionDivider} mt-2 pt-2 border-t border-[var(--border-subtle)] space-y-0.5`}>
            {expanded ? (
              <div className="px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)]">
                Perangkat Pembelajaran
              </div>
            ) : null}

            <SidebarGroup
              label="Perencanaan"
              icon={BookOpen}
              iconTone="bg-fern-200 text-fern-800"
              expanded={expanded}
              open={perencanaanOpen}
              active={currentPath === '/' && PERENCANAAN_PAGES.has(currentPage)}
              onToggle={onTogglePerencanaan}
              collapsedChildren={PERENCANAAN_ITEMS.map((item) => navItem(item))}
            >
              {PERENCANAAN_ITEMS.map((item) => navItem(item, true))}
            </SidebarGroup>

            <SidebarGroup
              label="Pelaksanaan"
              icon={ChalkboardTeacher}
              iconTone="bg-fern-100 text-fern-600"
              expanded={expanded}
              open={pelaksanaanOpen}
              active={currentPath === '/' && PELAKSANAAN_PAGES.has(currentPage)}
              onToggle={onTogglePelaksanaan}
              collapsedChildren={PELAKSANAAN_ITEMS.map((item) => navItem(item))}
            >
              {PELAKSANAAN_ITEMS.map((item) => navItem(item, true))}
            </SidebarGroup>

            <SidebarGroup
              label="Penilaian"
              icon={ClipboardText}
              iconTone="bg-fern-200 text-fern-700"
              expanded={expanded}
              open={penilaianOpen}
              active={currentPath === '/' && PENILAIAN_PAGES.has(currentPage)}
              onToggle={onTogglePenilaian}
              collapsedChildren={PENILAIAN_ITEMS.map((item) => navItem(item))}
            >
              {PENILAIAN_ITEMS.map((item) => navItem(item, true))}
            </SidebarGroup>
          </div>
        </>
      )}
      </nav>

      <div className={`${sectionDivider} mt-auto pt-3 border-t border-[var(--border-subtle)]`}>
        {onToggleExpanded ? (
          <button
            type="button"
            onClick={onToggleExpanded}
            title={expanded ? 'Sembunyikan Menu' : 'Tampilkan Menu'}
            aria-label={expanded ? 'Sembunyikan menu samping' : 'Tampilkan menu samping'}
            className={`flex min-h-[44px] items-center gap-2 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] cursor-pointer ${
              expanded ? 'w-full px-3' : 'mx-auto w-11 justify-center p-0'
            }`}
          >
            {expanded ? (
              <CaretLeft size={15} aria-hidden="true" />
            ) : (
              <CaretRight size={15} aria-hidden="true" />
            )}
            {expanded ? <span>Sembunyikan Menu</span> : null}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function getInitials(nama: string): string {
  const parts = nama.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'G';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function AppShell() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [navCollapsed, setNavCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('nav-collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // Submenu mulai tertutup saat halaman pertama kali dibuka; pengguna membukanya sendiri.
  const [adminGuruOpen, setAdminGuruOpen] = useState(false);
  const [adminLembagaOpen, setAdminLembagaOpen] = useState(false);
  const [adminMuridOpen, setAdminMuridOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [perencanaanOpen, setPerencanaanOpen] = useState(false);
  const [pelaksanaanOpen, setPelaksanaanOpen] = useState(false);
  const [penilaianOpen, setPenilaianOpen] = useState(false);
  const mobileDrawerRef = useRef<HTMLDialogElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  const location = useRouterState({ select: (s) => s.location });
  const currentPath = location.pathname;
  const currentPage = parsePage((location.search as { page?: unknown })?.page);
  const currentAdminTab = parseAdminTab((location.search as { tab?: unknown })?.tab);

  // Tutup drawer mobile & menu akun setelah berpindah halaman.
  useEffect(() => {
    setMobileNavOpen(false);
    const popover = accountMenuRef.current;
    if (popover?.matches(':popover-open')) {
      popover.hidePopover();
    }
  }, [currentPath, currentPage, currentAdminTab]);

  // Perbarui judul tab browser (SPA title) saat berpindah halaman/tab.
  useEffect(() => {
    if (currentPath === '/login') return;
    const topic =
      currentPath === '/admin'
        ? ADMIN_TAB_TITLES[currentAdminTab]
        : GURU_PAGE_TITLES[currentPage];
    document.title = `${topic} | Administrasi Guru Madrasah`;
  }, [currentPath, currentPage, currentAdminTab]);

  // Buka kelompok menu yang memuat halaman aktif, termasuk setelah reload
  // atau saat membuka tautan langsung. Kelompok lain tidak dipaksa menutup,
  // dan pengguna tetap bisa menutup kelompok yang sedang aktif.
  useEffect(() => {
    if (currentPath === '/admin') {
      if (ADMIN_GURU_ITEMS.some((item) => item.tab === currentAdminTab)) setAdminGuruOpen(true);
      if (ADMIN_LEMBAGA_ITEMS.some((item) => item.tab === currentAdminTab)) {
        setAdminLembagaOpen(true);
      }
      if (ADMIN_MURID_ITEMS.some((item) => item.tab === currentAdminTab)) setAdminMuridOpen(true);
      return;
    }

    if (PERENCANAAN_PAGES.has(currentPage)) setPerencanaanOpen(true);
    if (PELAKSANAAN_PAGES.has(currentPage)) setPelaksanaanOpen(true);
    if (PENILAIAN_PAGES.has(currentPage)) setPenilaianOpen(true);
  }, [currentPath, currentPage, currentAdminTab]);

  // Sinkronkan <dialog> drawer dengan state; tutup saat layar melebar ke desktop.
  useEffect(() => {
    if (isDesktop) {
      setMobileNavOpen(false);
      return;
    }
    const dialog = mobileDrawerRef.current;
    if (!dialog) return;
    if (mobileNavOpen && !dialog.open) {
      dialog.showModal();
    } else if (!mobileNavOpen && dialog.open) {
      dialog.close();
    }
  }, [mobileNavOpen, isDesktop]);

  useDialogLightDismiss(mobileDrawerRef, !isDesktop);

  // Ingat status ringkas/lebar sidebar agar tidak berubah setelah reload.
  useEffect(() => {
    try {
      window.localStorage.setItem('nav-collapsed', navCollapsed ? '1' : '0');
    } catch {
      // Abaikan bila localStorage tidak tersedia (mode privat).
    }
  }, [navCollapsed]);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => api.me(),
    retry: false,
  });

  const user = meQuery.data?.user;

  const isAdmin = user?.role === 'admin';

  const lembagaProfilQuery = useQuery({
    queryKey: ['lembaga', 'profil'],
    queryFn: () => api.getPublicLembagaProfil(),
    enabled: isAdmin,
    staleTime: 5 * 60 * 1000,
  });

  const logoutMutation = useMutation({
    mutationFn: () => api.logout(),
    onSuccess: () => {
      queryClient.clear();
      void navigate({ to: '/login' });
    },
  });

  if (!user) {
    return <Outlet />;
  }

  const namaLembaga = lembagaProfilQuery.data?.profil.namaMadrasah || 'MTs NW Pendem';

  const toggleNavigation = () => {
    if (isDesktop) {
      setNavCollapsed((v) => !v);
    } else {
      setMobileNavOpen((v) => !v);
    }
  };

  return (
    <div className="min-h-[100dvh] flex bg-[var(--bg)] text-[var(--text)] print:block print:min-h-0 print:bg-white">
      <a href="#main-content" className="skip-link visually-hidden no-print">
        Langsung ke konten utama
      </a>

      {isDesktop ? (
        <aside
          id="app-navigation-desktop"
          aria-label="Navigasi Utama"
          className={`sticky top-0 hidden h-[100dvh] shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--surface)] no-print transition-[width] duration-200 lg:flex ${
            navCollapsed ? 'w-[72px]' : 'w-[272px]'
          }`}
        >
          <div
            className={`flex min-h-16 shrink-0 items-center border-b border-[var(--border-subtle)] px-3 ${
              navCollapsed ? 'justify-center' : 'justify-between gap-2'
            }`}
          >
            {!navCollapsed ? (
              <img
                src="/logo-horizontal.png"
                alt="Administrasi Guru Madrasah"
                className="h-12 w-auto max-w-[210px] object-contain"
              />
            ) : null}
            <button
              type="button"
              onClick={toggleNavigation}
              aria-label={navCollapsed ? 'Tampilkan menu samping' : 'Sembunyikan menu samping'}
              aria-expanded={!navCollapsed}
              aria-controls="app-navigation-desktop"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              <List size={22} aria-hidden="true" />
            </button>
          </div>

          <div className={`flex flex-1 flex-col gap-1 overflow-y-auto ${navCollapsed ? 'p-1.5' : 'p-3'}`}>
            <SidebarContent
              user={user}
              currentPath={currentPath}
              currentPage={currentPage}
              currentAdminTab={currentAdminTab}
              expanded={!navCollapsed}
              adminGuruOpen={adminGuruOpen}
              adminLembagaOpen={adminLembagaOpen}
              adminMuridOpen={adminMuridOpen}
              perencanaanOpen={perencanaanOpen}
              pelaksanaanOpen={pelaksanaanOpen}
              penilaianOpen={penilaianOpen}
              onToggleAdminGuru={() => setAdminGuruOpen((v) => !v)}
              onToggleAdminLembaga={() => setAdminLembagaOpen((v) => !v)}
              onToggleAdminMurid={() => setAdminMuridOpen((v) => !v)}
              onTogglePerencanaan={() => setPerencanaanOpen((v) => !v)}
              onTogglePelaksanaan={() => setPelaksanaanOpen((v) => !v)}
              onTogglePenilaian={() => setPenilaianOpen((v) => !v)}
              onToggleExpanded={() => setNavCollapsed((v) => !v)}
            />
          </div>
        </aside>
      ) : (
        <dialog
          ref={mobileDrawerRef}
          id="app-navigation-drawer"
          aria-label="Menu navigasi"
          {...LIGHT_DISMISS_PROPS}
          onClose={() => setMobileNavOpen(false)}
          className="app-drawer-left m-0 h-[100dvh] max-h-none w-[min(300px,calc(100dvw-56px))] max-w-none overflow-hidden rounded-none border-0 border-r border-[var(--border-subtle)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-2xl backdrop:bg-[var(--overlay)]"
        >
          <div
            className="flex h-full flex-col overflow-y-auto p-3"
            onClick={(event) => {
              // Tutup drawer saat tautan menu diketuk (termasuk halaman yang sama).
              if ((event.target as HTMLElement).closest('a')) setMobileNavOpen(false);
            }}
          >
            <div className="-mx-3 mb-2 flex min-h-12 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3 pb-2">
              <img
                src="/logo-horizontal.png"
                alt="Administrasi Guru Madrasah"
                className="h-10 w-auto max-w-[200px] object-contain px-1"
              />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Tutup menu"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <SidebarContent
              user={user}
              currentPath={currentPath}
              currentPage={currentPage}
              currentAdminTab={currentAdminTab}
              expanded
              adminGuruOpen={adminGuruOpen}
              adminLembagaOpen={adminLembagaOpen}
              adminMuridOpen={adminMuridOpen}
              perencanaanOpen={perencanaanOpen}
              pelaksanaanOpen={pelaksanaanOpen}
              penilaianOpen={penilaianOpen}
              onToggleAdminGuru={() => setAdminGuruOpen((v) => !v)}
              onToggleAdminLembaga={() => setAdminLembagaOpen((v) => !v)}
              onToggleAdminMurid={() => setAdminMuridOpen((v) => !v)}
              onTogglePerencanaan={() => setPerencanaanOpen((v) => !v)}
              onTogglePelaksanaan={() => setPelaksanaanOpen((v) => !v)}
              onTogglePenilaian={() => setPenilaianOpen((v) => !v)}
            />
          </div>
        </dialog>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 no-print sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center">
            {!isDesktop ? (
              <img
                src="/logo-horizontal.png"
                alt="Administrasi Guru Madrasah"
                className="h-9 w-auto max-w-[180px] object-contain"
              />
            ) : null}
          </div>

          <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2.5">
            <div className="relative flex min-w-0 items-center gap-2 sm:gap-2.5">
              <div className="max-w-[110px] truncate text-right text-sm font-semibold leading-tight text-[var(--text)] sm:max-w-[240px]">
                {isAdmin ? namaLembaga : user.nama}
              </div>
              <button
                type="button"
                popoverTarget="account-menu"
                aria-expanded={accountMenuOpen}
                aria-controls="account-menu"
                aria-label={isAdmin ? `Menu ${namaLembaga}` : `Menu profil ${user.nama}`}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-fern-100 text-xs font-semibold text-[var(--primary)] ring-1 ring-fern-900/10">
                  {getInitials(isAdmin ? namaLembaga : user.nama)}
                </span>
              </button>
              <div
                ref={accountMenuRef}
                id="account-menu"
                popover="auto"
                onToggle={(event) => setAccountMenuOpen(event.newState === 'open')}
                className="w-44 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-1.5 shadow-lg"
              >
                <button
                  type="button"
                  onClick={() => {
                    accountMenuRef.current?.hidePopover();
                    logoutMutation.mutate();
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
                >
                  <SignOut size={16} aria-hidden="true" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>

            {!isDesktop ? (
              <button
                type="button"
                onClick={toggleNavigation}
                aria-label={mobileNavOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
                aria-expanded={mobileNavOpen}
                aria-controls="app-navigation-drawer"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <List size={22} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 p-3 outline-none sm:p-6 print:p-0">
          <div className="mx-auto max-w-[1440px] print:max-w-none">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

const rootRoute = createRootRoute({
  component: AppShell,
});

/**
 * Ambil sesi dari cache React Query bila masih segar. Ini mencegah permintaan
 * /api/auth/me pada setiap pindah halaman yang membuat navigasi terasa lambat.
 */
async function getSessionUser(): Promise<UserSession | null> {
  const res = await queryClient.ensureQueryData({
    queryKey: ['auth', 'me'],
    queryFn: () => api.me(),
    staleTime: AUTH_STALE_TIME,
  });

  return res.user;
}

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  beforeLoad: async () => {
    let existingUser: UserSession | null = null;
    try {
      existingUser = await getSessionUser();
    } catch {
      existingUser = null;
    }
    if (existingUser) {
      if (existingUser.role === 'admin') {
        throw redirect({ to: '/admin', search: { tab: 'ringkasan' } });
      }
      throw redirect({ to: '/', search: { page: 'home' } });
    }
  },
  component: function LoginRouteComponent() {
    const navigate = useNavigate();
    return (
      <Suspense fallback={<div className="grid min-h-[60vh] place-items-center p-6 text-sm text-[var(--text-muted)]">Memuat halaman...</div>}>
        <LoginPage
          onLoggedIn={(user) => {
            if (user.role === 'admin') {
              void navigate({ to: '/admin', search: { tab: 'ringkasan' } });
            } else {
              void navigate({ to: '/', search: { page: 'home' } });
            }
          }}
        />
      </Suspense>
    );
  },
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  validateSearch: (search: Record<string, unknown>): { page: GuruPageId } => ({
    page: parsePage(search.page),
  }),
  beforeLoad: async () => {
    let user: UserSession | null = null;
    try {
      user = await getSessionUser();
    } catch {
      user = null;
    }
    if (!user) {
      throw redirect({ to: '/login' });
    }
    if (user.role === 'admin') {
      throw redirect({ to: '/admin', search: { tab: 'ringkasan' } });
    }
    return { user };
  },
  component: function HomeRouteComponent() {
    const { page } = indexRoute.useSearch();
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const meQuery = useQuery({
      queryKey: ['auth', 'me'],
      queryFn: () => api.me(),
      retry: false,
    });
    const logoutMut = useMutation({
      mutationFn: () => api.logout(),
      onSuccess: () => {
        queryClient.clear();
        void navigate({ to: '/login' });
      },
    });
    if (!meQuery.data?.user) return null;
    return (
      <Suspense fallback={<div className="grid min-h-[60vh] place-items-center p-6 text-sm text-[var(--text-muted)]">Memuat halaman...</div>}>
        <GuruWorkspace user={meQuery.data.user} page={page} onLogout={() => logoutMut.mutate()} />
      </Suspense>
    );
  },
});

const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin',
  validateSearch: (search: Record<string, unknown>): { tab: AdminTab } => ({
    tab: parseAdminTab(search.tab),
  }),
  beforeLoad: async () => {
    let user: UserSession | null = null;
    try {
      user = await getSessionUser();
    } catch {
      user = null;
    }
    if (!user) {
      throw redirect({ to: '/login' });
    }
    if (user.role !== 'admin') {
      throw redirect({ to: '/', search: { page: 'home' } });
    }
    return { user };
  },
  component: function AdminRouteComponent() {
    const { tab } = adminRoute.useSearch();
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const meQuery = useQuery({
      queryKey: ['auth', 'me'],
      queryFn: () => api.me(),
      retry: false,
    });
    const logoutMut = useMutation({
      mutationFn: () => api.logout(),
      onSuccess: () => {
        queryClient.clear();
        void navigate({ to: '/login' });
      },
    });
    if (!meQuery.data?.user) return null;
    return (
      <Suspense fallback={<div className="grid min-h-[60vh] place-items-center p-6 text-sm text-[var(--text-muted)]">Memuat halaman...</div>}>
        <AdminWorkspace
          user={meQuery.data.user}
          tab={tab}
          onLogout={() => logoutMut.mutate()}
        />
      </Suspense>
    );
  },
});

const routeTree = rootRoute.addChildren([loginRoute, indexRoute, adminRoute]);

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
