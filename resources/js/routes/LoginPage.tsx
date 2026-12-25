import {
  ArrowRight,
  BookOpen,
  Calendar,
  Eye,
  EyeSlash,
  List,
  TrendUp,
  X,
} from '@phosphor-icons/react';
import type { UserSession } from '@madrasah/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { RecaptchaWidget } from '../components/RecaptchaWidget';
import { api } from '../lib/api';
import { getCurrentRelease } from '../lib/appRelease';
import { LIGHT_DISMISS_PROPS, useDialogLightDismiss } from '../lib/dialog';

const FEATURE_GROUPS = [
  {
    title: 'Perencanaan',
    icon: Calendar,
    items: [
      'Kalender Pendidikan Madrasah',
      'Rincian Pekan Efektif',
      'Program Tahunan',
      'Program Semester',
      'CP & Alur Tujuan (ATP)',
      'Modul Ajar / RPP',
      'Kriteria Ketercapaian (KKTP)',
    ],
  },
  {
    title: 'Pelaksanaan',
    icon: BookOpen,
    items: [
      'Jadwal Mengajar Guru',
      'Jurnal Mengajar Harian',
      'Daftar Hadir Siswa',
      'Bahan Ajar / Materi',
      'LKPD Peserta Didik',
    ],
  },
  {
    title: 'Penilaian',
    icon: TrendUp,
    items: [
      'Kisi-Kisi & Bank Soal',
      'Daftar Nilai (Buku Nilai)',
      'Analisis Hasil Penilaian',
      'Program Remedial & Pengayaan',
      'Catatan Bimbingan & RDM',
    ],
  },
] as const;

function FeatureGroups({ className = '' }: { className?: string }) {
  return (
    <div className={className}>
      {FEATURE_GROUPS.map(({ title, icon: Icon, items }) => (
        <div
          key={title}
          className="flex h-full flex-col overflow-hidden rounded-xl border border-[#d9e4d2] bg-[#f7faf5] shadow-[0_2px_10px_rgba(38,64,28,0.05)]"
        >
          <h3 className="flex items-center gap-2 bg-[#e2eedd] px-4 py-3 text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-[#1f4520]">
            <Icon size={16} aria-hidden="true" />
            <span>{title}</span>
          </h3>
          <ul className="flex flex-1 flex-col gap-2 p-3">
            {items.map((item) => (
              <li
                key={item}
                className="flex items-center rounded-md border border-[#e2e8dd] bg-white px-3 py-2 text-[0.82rem] leading-snug text-[#20301f] xl:py-2.5"
              >
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

interface LoginPageProps {
  onLoggedIn: (user: UserSession) => void;
}

export function LoginPage({ onLoggedIn }: LoginPageProps) {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [recaptchaToken, setRecaptchaToken] = useState('');
  const [recaptchaResetKey, setRecaptchaResetKey] = useState(0);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const featuresDialogRef = useRef<HTMLDialogElement>(null);
  const featuresDialogId = useId();
  const appVersion = getCurrentRelease().version;

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => api.me(),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const authConfigQuery = useQuery({
    queryKey: ['auth', 'config'],
    queryFn: () => api.authConfig(),
    staleTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });

  const recaptchaSource = authConfigQuery.data ?? meQuery.data;
  const recaptchaSiteKey = recaptchaSource?.recaptchaSiteKey ?? '';
  const recaptchaEnabled =
    Boolean(recaptchaSource?.recaptchaAktif) && Boolean(recaptchaSiteKey);

  useEffect(() => {
    document.title = 'Masuk | Administrasi Guru Madrasah';
  }, []);

  useEffect(() => {
    const dialog = featuresDialogRef.current;
    if (!dialog) return;

    if (featuresOpen && !dialog.open) {
      dialog.showModal();
    } else if (!featuresOpen && dialog.open) {
      dialog.close();
    }
  }, [featuresOpen]);

  useDialogLightDismiss(featuresDialogRef);

  const loginMutation = useMutation({
    mutationFn: () => api.login({ username, password, recaptchaToken }),
    onSuccess: (res) => {
      queryClient.setQueryData(['auth', 'me'], res);
      onLoggedIn(res.user);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Login gagal.');
      void meQuery.refetch();
      void authConfigQuery.refetch();
      if (recaptchaEnabled) {
        setRecaptchaResetKey((k) => k + 1);
      }
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (recaptchaEnabled && !recaptchaToken) {
      setErrorMsg('Silakan centang verifikasi reCAPTCHA terlebih dahulu.');
      return;
    }
    loginMutation.mutate();
  };

  return (
    <div className="relative flex min-h-[100dvh] flex-col bg-[#f5f3e8] px-5 pb-6 pt-8 sm:px-8">
      <button
        type="button"
        onClick={() => setFeaturesOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={featuresOpen}
        aria-controls={featuresDialogId}
        aria-label="Buka daftar modul administrasi pembelajaran"
        title="Daftar Modul Administrasi Pembelajaran"
        className="fixed right-4 top-4 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow)] transition-colors hover:bg-[var(--surface-muted)] cursor-pointer sm:right-6 sm:top-6"
      >
        <List size={20} weight="bold" aria-hidden="true" />
      </button>

      <main className="mx-auto flex w-full max-w-[384px] flex-1 flex-col items-center justify-center">
        <img
          src="/logo-vertical.png"
          alt="Logo SAPG - Sistem Administrasi Pembelajaran Guru"
          className="h-[168px] w-auto max-w-full object-contain sm:h-[188px]"
        />
        <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.32em] text-[#2f5b2a]">
          Portal Guru
        </p>

        <section
          aria-labelledby="login-heading"
          className="mt-8 w-full rounded-xl border border-[#e7e3d5] bg-white px-6 py-7 shadow-[0_10px_28px_rgba(40,48,32,0.10)] sm:px-7 sm:py-8"
        >
          <h1
            id="login-heading"
            className="text-center text-[1.5rem] font-semibold leading-tight tracking-[-0.01em] text-[#1a2814]"
          >
            Masuk
          </h1>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {errorMsg ? (
              <div
                role="alert"
                className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
              >
                {errorMsg}
              </div>
            ) : null}

            <label className="block space-y-1.5 text-[13px]">
              <span className="font-medium text-[#2b3a22]">
                Username <span className="text-[var(--danger)]" aria-hidden="true">*</span>
              </span>
              <input
                type="text"
                name="username"
                required
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="next"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username atau NUPTK/NIK"
                className="w-full min-h-[46px] rounded-lg border border-[#d9d8cd] bg-white px-3.5 py-2.5 text-sm text-[#1d2b17] outline-none placeholder:text-[#9a9a8d] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15"
              />
            </label>

            <div className="block space-y-1.5 text-[13px]">
              <label htmlFor="login-password" className="block font-medium text-[#2b3a22]">
                Masukkan password <span className="text-[var(--danger)]" aria-hidden="true">*</span>
              </label>
              <div className="relative flex items-center">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  required
                  autoComplete="current-password"
                  enterKeyHint="done"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full min-h-[46px] rounded-lg border border-[#d9d8cd] bg-white py-2.5 pl-3.5 pr-12 text-sm text-[#1d2b17] outline-none placeholder:text-[#9a9a8d] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  aria-pressed={showPassword}
                  title={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2 inline-flex h-9 w-9 items-center justify-center rounded-md text-[#6d7a63] transition-colors hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--primary)] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeSlash size={18} weight="bold" aria-hidden="true" />
                  ) : (
                    <Eye size={18} weight="bold" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {recaptchaEnabled ? (
              <RecaptchaWidget
                siteKey={recaptchaSiteKey}
                resetKey={recaptchaResetKey}
                onTokenChange={setRecaptchaToken}
              />
            ) : null}

            <button
              type="submit"
              disabled={loginMutation.isPending}
              className="mt-2 min-h-[46px] w-full rounded-lg bg-[var(--primary)] px-6 py-2.5 text-sm font-semibold text-white shadow-[0_2px_6px_rgba(35,69,18,0.25)] transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60 cursor-pointer"
            >
              {loginMutation.isPending ? 'Memproses...' : 'Masuk'}
            </button>
          </form>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-[384px] flex-wrap items-center justify-center gap-x-2 gap-y-1 pt-6 text-center text-[11px] tracking-[0.06em] text-[#8a8878]">
        <span>© RASMANTECH 2026</span>
        <ArrowRight size={12} aria-hidden="true" />
        <span>Versi {appVersion}</span>
      </footer>

      {/* Daftar modul administrasi pembelajaran sebagai popup berukuran mobile */}
      <dialog
        id={featuresDialogId}
        ref={featuresDialogRef}
        {...LIGHT_DISMISS_PROPS}
        onClose={() => {
          if (featuresDialogRef.current) featuresDialogRef.current.returnValue = '';
          setFeaturesOpen(false);
        }}
        aria-labelledby="fitur-dialog-title"
        className="m-auto max-h-[85dvh] w-[min(420px,calc(100dvw-24px))] overflow-hidden overscroll-contain rounded-2xl border border-[var(--border-subtle)] bg-[#f7faf4] p-0 text-[var(--text)] shadow-2xl backdrop:bg-[var(--overlay)] backdrop:backdrop-blur-[2px]"
      >
        <div className="flex max-h-[85dvh] flex-col">
          <div className="shrink-0 border-b border-[var(--border-subtle)] bg-white px-4 py-3.5 sm:px-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">
                  Portal Guru
                </p>
                <h1 id="fitur-dialog-title" className="mt-0.5 text-base font-semibold leading-snug">
                  Modul Administrasi Pembelajaran
                </h1>
              </div>
              <button
                type="button"
                onClick={() => setFeaturesOpen(false)}
                aria-label="Tutup daftar modul"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)] cursor-pointer"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5">
            <p className="mb-3.5 text-xs text-[#55664c]">
              Pilih modul untuk mengakses dokumen dan administrasi guru.
            </p>
            <FeatureGroups className="space-y-4" />
          </div>
        </div>
      </dialog>
    </div>
  );
}
