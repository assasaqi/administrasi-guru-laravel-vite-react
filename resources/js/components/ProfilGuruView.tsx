import { CircleNotch, Eye, EyeSlash, Key, UserCircle } from '@phosphor-icons/react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { useQueryTab } from '../lib/useQueryTab';
import type { UserSession } from '../lib/shared';

const PROFIL_TAB_VALUES = ['profil', 'keamanan'] as const;

function formatTanggalIndo(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso.trim();
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso.trim();
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function InfoField({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-1 py-3 @sm:grid-cols-[160px_minmax(0,1fr)] @sm:items-center @sm:gap-4">
      <dt className="text-xs font-medium text-[var(--text-muted)]">{label}</dt>
      <dd
        className={`min-w-0 text-sm font-medium text-[var(--text)] [overflow-wrap:anywhere] ${
          mono ? 'font-mono' : ''
        }`}
      >
        {value || '-'}
      </dd>
    </div>
  );
}

export function ProfilGuruView({ user }: { user: UserSession }) {
  const [tab, setTab] = useQueryTab('profil_tab', 'profil', PROFIL_TAB_VALUES);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);

  const profilQuery = useQuery({
    queryKey: ['profil-guru'],
    queryFn: () => api.getGuruProfil(),
  });

  const detail = profilQuery.data?.profil;
  const username = detail?.username || user.username;
  const nama = detail?.nama || user.nama;
  const jabatan = detail?.jabatan || user.jabatan || 'Guru Mata Pelajaran';
  const mapel = detail?.mapel && detail.mapel !== '-' ? detail.mapel : '-';
  const status = detail?.status ?? 'Aktif';

  const jenisKelamin =
    detail?.jk === 'L' ? 'Laki-laki' : detail?.jk === 'P' ? 'Perempuan' : '-';
  const ttl = [
    detail?.tempatLahir?.trim() ?? '',
    detail?.tanggalLahir ? formatTanggalIndo(detail.tanggalLahir) : '',
  ]
    .filter(Boolean)
    .join(', ');

  const passMut = useMutation({
    mutationFn: () => api.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
    },
  });

  return (
    <div className="space-y-5">
      <div className="no-print">
        <h1 className="text-[13px] font-medium">Profil Guru</h1>
      </div>

      {profilQuery.error ? (
        <p
          role="alert"
          className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-4 py-3 text-sm text-[var(--danger)]"
        >
          {profilQuery.error.message}
        </p>
      ) : null}

      <div
        role="group"
        aria-label="Menu profil guru"
        className="no-print grid w-full grid-cols-2 items-stretch gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-1 sm:inline-flex sm:w-auto lg:hidden"
      >
        <button
          type="button"
          aria-pressed={tab === 'profil'}
          onClick={() => setTab('profil')}
          className={`inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 text-xs transition-colors cursor-pointer sm:text-sm ${
            tab === 'profil'
              ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] font-semibold'
              : 'text-[var(--text-muted)] font-medium hover:bg-[var(--nav-hover-bg)]'
          }`}
        >
          Identitas & Tugas
        </button>
        <button
          type="button"
          aria-pressed={tab === 'keamanan'}
          onClick={() => setTab('keamanan')}
          className={`inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 text-xs transition-colors cursor-pointer sm:text-sm ${
            tab === 'keamanan'
              ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] font-semibold'
              : 'text-[var(--text-muted)] font-medium hover:bg-[var(--nav-hover-bg)]'
          }`}
        >
          Keamanan Akun
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:items-start">
        <section
          className={`space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] sm:p-6 lg:col-span-2 ${
            tab === 'profil' ? '' : 'hidden lg:block'
          }`}
        >
          {profilQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-[var(--text-muted)]">
              <CircleNotch size={18} className="animate-spin" aria-hidden="true" />
              <span>Memuat detail profil guru...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-2">
                <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  <UserCircle size={15} aria-hidden="true" />
                  <span>Data Kepegawaian</span>
                </h2>
                <dl className="@container divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)]/35 px-4">
                  <InfoField label="Nama Lengkap" value={nama} />
                  <InfoField label="NUPTK / NIK" value={detail?.nuptkNik || '-'} mono />
                  <InfoField label="NIP" value={detail?.nip && detail.nip !== '-' ? detail.nip : '-'} mono />
                  <InfoField label="Jenis Kelamin" value={jenisKelamin} />
                  <InfoField label="Tempat, Tanggal Lahir" value={ttl || '-'} />
                  <InfoField label="Pendidikan Terakhir" value={detail?.pendidikan || '-'} />
                </dl>
              </div>

              <div className="space-y-2">
                <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  <Key size={15} aria-hidden="true" />
                  <span>Penugasan & Akun</span>
                </h2>
                <dl className="@container divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)]/35 px-4">
                  <InfoField label="Username Login" value={username} mono />
                  <InfoField label="Jabatan" value={jabatan} />
                  <InfoField label="Mata Pelajaran" value={mapel} />
                  <InfoField label="Wali Kelas" value={detail?.waliKelas || '-'} />
                  <InfoField label="Status Akun" value={status} />
                </dl>
              </div>
            </div>
          )}

        </section>

        <section
          className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] sm:p-6 ${
            tab === 'keamanan' ? '' : 'hidden lg:block'
          }`}
        >
          <h2 className="text-base font-semibold">Keamanan Akun</h2>

          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              passMut.mutate();
            }}
            className="mt-5 space-y-4"
          >
            {passMut.error ? (
              <p
                role="alert"
                className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3 py-2 text-center text-xs text-[var(--danger)]"
              >
                {passMut.error.message}
              </p>
            ) : null}
            {passMut.data ? (
              <p
                role="status"
                aria-live="polite"
                className="rounded-lg border border-[var(--success)]/30 bg-[var(--success-bg)] px-3 py-2 text-center text-xs text-[var(--success)]"
              >
                {passMut.data.message}
              </p>
            ) : null}

            <div className="space-y-1.5">
              <label htmlFor="profil-current-password" className="block text-xs font-semibold text-[var(--text-muted)]">
                Password Saat Ini
              </label>
              <div className="relative">
                <input
                  id="profil-current-password"
                  type={showCurrentPassword ? 'text' : 'password'}
                  name="current-password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] pl-3 pr-11 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((v) => !v)}
                  aria-label={showCurrentPassword ? 'Sembunyikan password saat ini' : 'Tampilkan password saat ini'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text)] cursor-pointer"
                >
                  {showCurrentPassword ? (
                    <EyeSlash size={16} aria-hidden="true" />
                  ) : (
                    <Eye size={16} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profil-new-password" className="block text-xs font-semibold text-[var(--text-muted)]">
                Password Baru (minimal 6 karakter)
              </label>
              <div className="relative">
                <input
                  id="profil-new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  name="new-password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] pl-3 pr-11 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  aria-label={showNewPassword ? 'Sembunyikan password baru' : 'Tampilkan password baru'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text)] cursor-pointer"
                >
                  {showNewPassword ? (
                    <EyeSlash size={16} aria-hidden="true" />
                  ) : (
                    <Eye size={16} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={passMut.isPending}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer disabled:opacity-60"
            >
              {passMut.isPending ? (
                <CircleNotch size={16} className="animate-spin" aria-hidden="true" />
              ) : null}
              <span>{passMut.isPending ? 'Menyimpan...' : 'Simpan'}</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

