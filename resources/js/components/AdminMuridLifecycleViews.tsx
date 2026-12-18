import {
  KELAS_OPTIONS,
  TAHUN_PELAJARAN_OPTIONS,
  type LembagaProfilInput,
  type SiswaItem,
  type SiswaRiwayatItem,
} from '@madrasah/shared';
import {
  ArrowCounterClockwise,
  ArrowRight,
  ArrowsClockwise,
  Buildings,
  CircleNotch,
  Copy,
  FileXls,
  GraduationCap,
  Key,
  MagnifyingGlass,
  Trash,
  User,
} from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { copyTsv, downloadCsv } from '../lib/csv';
import { useLembagaProfil } from '../lib/useLembagaData';
import { useConfirm } from './ConfirmDialog';
import { DataTable } from './DataTable';
import { ModalDialog } from './ModalDialog';
import { TableRowActions } from './TableRowActions';

const JENIS_RIWAYAT_LABELS: Record<string, string> = {
  pindah_kelas: 'Pindah Kelas',
  naik_kelas: 'Naik Kelas',
  lulus: 'Kelulusan / Alumni',
  mutasi: 'Mutasi Keluar',
  aktif_kembali: 'Aktif Kembali',
};

function formatTanggalIndo(iso: string): string {
  const trimmed = iso.trim();
  if (!trimmed) return '-';
  const datePart = trimmed.slice(0, 10);
  const d = new Date(`${datePart}T00:00:00`);
  if (Number.isNaN(d.getTime())) return trimmed;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function ProfilMadrasahView() {
  const qc = useQueryClient();
  const profilQuery = useQuery({
    queryKey: ['admin', 'lembaga', 'profil'],
    queryFn: () => api.getLembagaProfil(),
  });

  const profil = profilQuery.data?.profil;
  const invalidateProfil = () => {
    void qc.invalidateQueries({ queryKey: ['admin', 'lembaga', 'profil'] });
    void qc.invalidateQueries({ queryKey: ['lembaga', 'profil'] });
    void qc.invalidateQueries({ queryKey: ['admin', 'pengaturan'] });
  };

  const [pimpinan, setPimpinan] = useState({ kepalaMadrasah: '', nipKepala: '' });
  const [pimpinanNotice, setPimpinanNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!profil) return;
    setPimpinan({
      kepalaMadrasah: profil.kepalaMadrasah ?? '',
      nipKepala: profil.nipKepala ?? '',
    });
  }, [profil?.kepalaMadrasah, profil?.nipKepala]);

  const savePimpinanMut = useMutation({
    mutationFn: () =>
      api.updateLembagaProfil({
        kepalaMadrasah: pimpinan.kepalaMadrasah,
        nipKepala: pimpinan.nipKepala,
      }),
    onSuccess: (res) => {
      setPimpinanNotice({ type: 'ok', text: res.message || 'Data pimpinan berhasil disimpan.' });
      invalidateProfil();
    },
    onError: (err: unknown) => {
      setPimpinanNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Data pimpinan gagal disimpan.',
      });
    },
  });

  const [identitas, setIdentitas] = useState({
    namaMadrasah: '',
    nsm: '',
    npsn: '',
    alamat: '',
    kecamatan: '',
    kabupatenKota: '',
    provinsi: '',
    telepon: '',
    email: '',
  });
  const [identitasNotice, setIdentitasNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!profil) return;
    setIdentitas({
      namaMadrasah: profil.namaMadrasah ?? '',
      nsm: profil.nsm ?? '',
      npsn: profil.npsn ?? '',
      alamat: profil.alamat ?? '',
      kecamatan: profil.kecamatan ?? '',
      kabupatenKota: profil.kabupatenKota ?? '',
      provinsi: profil.provinsi ?? '',
      telepon: profil.telepon ?? '',
      email: profil.email ?? '',
    });
  }, [
    profil?.namaMadrasah,
    profil?.nsm,
    profil?.npsn,
    profil?.alamat,
    profil?.kecamatan,
    profil?.kabupatenKota,
    profil?.provinsi,
    profil?.telepon,
    profil?.email,
  ]);

  const saveIdentitasMut = useMutation({
    mutationFn: () =>
      api.updateLembagaProfil({
        namaMadrasah: identitas.namaMadrasah.trim(),
        nsm: identitas.nsm,
        npsn: identitas.npsn,
        alamat: identitas.alamat,
        kecamatan: identitas.kecamatan,
        kabupatenKota: identitas.kabupatenKota,
        provinsi: identitas.provinsi,
        telepon: identitas.telepon,
        email: identitas.email,
      }),
    onSuccess: (res) => {
      setIdentitasNotice({ type: 'ok', text: res.message || 'Data madrasah berhasil disimpan.' });
      invalidateProfil();
    },
    onError: (err: unknown) => {
      setIdentitasNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Data madrasah gagal disimpan.',
      });
    },
  });

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [logoNotice, setLogoNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const uploadLogoMut = useMutation({
    mutationFn: async (file: File) => {
      const upload = await api.uploadFile(file, 'foto');
      await api.updateLembagaProfil({ logoUrl: upload.url });
      return upload;
    },
    onSuccess: () => {
      setLogoNotice({ type: 'ok', text: 'Logo madrasah berhasil diunggah.' });
      invalidateProfil();
    },
    onError: (err: unknown) => {
      setLogoNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Logo madrasah gagal diunggah.',
      });
    },
    onSettled: () => {
      if (logoInputRef.current) logoInputRef.current.value = '';
    },
  });

  const removeLogoMut = useMutation({
    mutationFn: () => api.updateLembagaProfil({ logoUrl: '' }),
    onSuccess: () => {
      setLogoNotice({ type: 'ok', text: 'Logo madrasah berhasil dihapus.' });
      invalidateProfil();
    },
    onError: (err: unknown) => {
      setLogoNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Logo madrasah gagal dihapus.',
      });
    },
  });

  const syncMut = useMutation({
    mutationFn: () => api.syncLembagaProfil(),
    onSuccess: (res) => {
      setLogoNotice({ type: 'ok', text: res.message || 'Profil madrasah berhasil disinkronkan.' });
      qc.setQueryData(['admin', 'lembaga', 'profil'], { ok: true, profil: res.profil });
      invalidateProfil();
    },
    onError: (err: unknown) => {
      setLogoNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Sinkron profil gagal.',
      });
    },
  });

  const [passForm, setPassForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passNotice, setPassNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const changePassMut = useMutation({
    mutationFn: () =>
      api.changePassword({
        currentPassword: passForm.currentPassword,
        newPassword: passForm.newPassword,
      }),
    onSuccess: (res) => {
      setPassForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPassNotice({ type: 'ok', text: res.message || 'Password berhasil diperbarui.' });
    },
    onError: (err: unknown) => {
      setPassNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Password gagal diperbarui.',
      });
    },
  });

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    setPassNotice(null);
    if (passForm.newPassword.length < 6) {
      setPassNotice({ type: 'err', text: 'Password baru minimal 6 karakter.' });
      return;
    }
    if (passForm.newPassword !== passForm.confirmPassword) {
      setPassNotice({ type: 'err', text: 'Konfirmasi password tidak sesuai dengan password baru.' });
      return;
    }
    changePassMut.mutate();
  };

  const handleLogoChange = (file: File | undefined) => {
    if (!file) return;
    setLogoNotice(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setLogoNotice({ type: 'err', text: 'Format logo harus JPG, PNG, atau WebP.' });
      if (logoInputRef.current) logoInputRef.current.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoNotice({ type: 'err', text: 'Ukuran logo maksimal 2 MB.' });
      if (logoInputRef.current) logoInputRef.current.value = '';
      return;
    }
    uploadLogoMut.mutate(file);
  };

  const isLogoBusy = uploadLogoMut.isPending || removeLogoMut.isPending || syncMut.isPending;

  const noticeClass = (type: 'ok' | 'err') =>
    type === 'ok'
      ? 'rounded-lg border border-[var(--success)]/30 bg-[var(--success-bg)] px-3 py-2 text-xs text-[var(--success)]'
      : 'rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]';

  return (
    <div className="space-y-4">
      {profilQuery.error ? (
        <p role="alert" className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-4 py-3 text-sm text-[var(--danger)]">
          {profilQuery.error.message}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
        <div className="space-y-5">
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 text-center shadow-[var(--shadow)]">
            {profilQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-[var(--text-muted)]">
                <CircleNotch size={18} className="animate-spin" aria-hidden="true" />
                <span>Memuat profil madrasah...</span>
              </div>
            ) : (
              <>
                {profil?.logoUrl ? (
                  <img
                    src={profil.logoUrl}
                    alt={`Logo ${profil.namaMadrasah || 'madrasah'}`}
                    className="mx-auto h-28 w-28 object-contain"
                  />
                ) : (
                  <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-2xl bg-fern-50 text-fern-700">
                    <Buildings size={56} weight="duotone" aria-hidden="true" />
                  </div>
                )}

                <h2 className="mt-3 text-base font-semibold uppercase tracking-wide text-[var(--text)]">
                  {profil?.namaMadrasah || 'Profil Madrasah'}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">Proktor</p>

                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handleLogoChange(e.target.files?.[0])}
                />

                <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    disabled={!profil?.logoUrl || isLogoBusy}
                    onClick={() => {
                      setLogoNotice(null);
                      removeLogoMut.mutate();
                    }}
                    className="inline-flex h-8 items-center justify-center rounded-md bg-[var(--danger)] px-2.5 text-[11px] font-medium text-white hover:opacity-90 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Hapus Logo
                  </button>
                  <button
                    type="button"
                    disabled={isLogoBusy}
                    onClick={() => {
                      setLogoNotice(null);
                      logoInputRef.current?.click();
                    }}
                    className="inline-flex h-8 items-center justify-center rounded-md bg-[var(--primary)] px-2.5 text-[11px] font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {uploadLogoMut.isPending ? 'Mengunggah...' : 'Upload Logo'}
                  </button>
                  <button
                    type="button"
                    disabled={isLogoBusy}
                    onClick={() => {
                      setLogoNotice(null);
                      syncMut.mutate();
                    }}
                    className="inline-flex h-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {syncMut.isPending ? 'Menyinkronkan...' : 'Sinkron Profile'}
                  </button>
                </div>

                {logoNotice ? (
                  <p role={logoNotice.type === 'err' ? 'alert' : 'status'} className={`mt-3 text-left ${noticeClass(logoNotice.type)}`}>
                    {logoNotice.text}
                  </p>
                ) : null}
              </>
            )}
          </section>

          <section className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] shadow-[var(--shadow)]">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
              <Key size={16} weight="fill" className="text-[var(--text-muted)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[var(--text)]">Ubah Password</h2>
            </div>

            <form onSubmit={handlePasswordSubmit}>
              <div className="space-y-3.5 p-5">
                {passNotice ? (
                  <p role={passNotice.type === 'err' ? 'alert' : 'status'} className={noticeClass(passNotice.type)}>
                    {passNotice.text}
                  </p>
                ) : null}

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[var(--text-muted)]">Password Lama</span>
                  <input
                    type="password"
                    name="current-password"
                    autoComplete="current-password"
                    required
                    placeholder="Masukkan Password lama"
                    value={passForm.currentPassword}
                    onChange={(e) => setPassForm({ ...passForm, currentPassword: e.target.value })}
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[var(--text-muted)]">Password Baru</span>
                  <input
                    type="password"
                    name="new-password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    placeholder="Masukkan Password baru"
                    value={passForm.newPassword}
                    onChange={(e) => setPassForm({ ...passForm, newPassword: e.target.value })}
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[var(--text-muted)]">Konfirmasi Password</span>
                  <input
                    type="password"
                    name="confirm-password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    placeholder="Masukkan Password Baru"
                    value={passForm.confirmPassword}
                    onChange={(e) => setPassForm({ ...passForm, confirmPassword: e.target.value })}
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                  />
                </label>
              </div>

              <div className="flex justify-end border-t border-[var(--border-subtle)] px-5 py-3">
                <button
                  type="submit"
                  disabled={changePassMut.isPending}
                  className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-[var(--primary)] px-4 text-xs font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer disabled:opacity-60"
                >
                  {changePassMut.isPending ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </section>
        </div>

        <div className="space-y-5">
          <section className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] shadow-[var(--shadow)]">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
              <Buildings size={16} weight="fill" className="text-[var(--text-muted)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[var(--text)]">Identitas Madrasah</h2>
            </div>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                setIdentitasNotice(null);
                if (identitas.namaMadrasah.trim().length < 2) {
                  setIdentitasNotice({ type: 'err', text: 'Nama madrasah wajib diisi.' });
                  return;
                }
                saveIdentitasMut.mutate();
              }}
            >
              <div className="space-y-4 p-5">
                {identitasNotice ? (
                  <p
                    role={identitasNotice.type === 'err' ? 'alert' : 'status'}
                    className={noticeClass(identitasNotice.type)}
                  >
                    {identitasNotice.text}
                  </p>
                ) : null}

                {profilQuery.isLoading ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--text-muted)]">
                    <CircleNotch size={18} className="animate-spin" aria-hidden="true" />
                    <span>Memuat profil madrasah...</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Nama Madrasah</span>
                      <input
                        required
                        value={identitas.namaMadrasah}
                        onChange={(e) => setIdentitas({ ...identitas, namaMadrasah: e.target.value })}
                        placeholder="Nama Madrasah"
                        className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">NSM</span>
                      <input
                        value={identitas.nsm}
                        onChange={(e) => setIdentitas({ ...identitas, nsm: e.target.value })}
                        placeholder="Nomor Statistik Madrasah"
                        className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">NPSN</span>
                      <input
                        value={identitas.npsn}
                        onChange={(e) => setIdentitas({ ...identitas, npsn: e.target.value })}
                        placeholder="Nomor NPSN"
                        className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                      />
                    </label>

                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Alamat</span>
                      <textarea
                        rows={2}
                        value={identitas.alamat}
                        onChange={(e) => setIdentitas({ ...identitas, alamat: e.target.value })}
                        placeholder="Alamat madrasah"
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Kecamatan</span>
                      <input
                        value={identitas.kecamatan}
                        onChange={(e) => setIdentitas({ ...identitas, kecamatan: e.target.value })}
                        placeholder="Kecamatan"
                        className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Kabupaten/Kota</span>
                      <input
                        value={identitas.kabupatenKota}
                        onChange={(e) => setIdentitas({ ...identitas, kabupatenKota: e.target.value })}
                        placeholder="Kabupaten/Kota"
                        className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Provinsi</span>
                      <input
                        value={identitas.provinsi}
                        onChange={(e) => setIdentitas({ ...identitas, provinsi: e.target.value })}
                        placeholder="Provinsi"
                        className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Telepon</span>
                      <input
                        value={identitas.telepon}
                        onChange={(e) => setIdentitas({ ...identitas, telepon: e.target.value })}
                        placeholder="Nomor telepon madrasah"
                        className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                      />
                    </label>

                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Email</span>
                      <input
                        type="email"
                        value={identitas.email}
                        onChange={(e) => setIdentitas({ ...identitas, email: e.target.value })}
                        placeholder="email@madrasah.sch.id"
                        className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="flex justify-end border-t border-[var(--border-subtle)] px-5 py-3">
                <button
                  type="submit"
                  disabled={saveIdentitasMut.isPending || profilQuery.isLoading}
                  className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-[var(--primary)] px-5 text-xs font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer disabled:opacity-60"
                >
                  {saveIdentitasMut.isPending ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </section>

          <section className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] shadow-[var(--shadow)]">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
              <User size={16} weight="fill" className="text-[var(--text-muted)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[var(--text)]">Pimpinan</h2>
            </div>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                setPimpinanNotice(null);
                savePimpinanMut.mutate();
              }}
            >
              <div className="space-y-4 p-5">
                {pimpinanNotice ? (
                  <p role={pimpinanNotice.type === 'err' ? 'alert' : 'status'} className={noticeClass(pimpinanNotice.type)}>
                    {pimpinanNotice.text}
                  </p>
                ) : null}

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Nama</span>
                  <input
                    value={pimpinan.kepalaMadrasah}
                    onChange={(e) => setPimpinan({ ...pimpinan, kepalaMadrasah: e.target.value })}
                    placeholder="Nama Kepala Madrasah"
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                  />
                  <span className="mt-1 block text-xs text-[var(--text-muted)]">Nama Kepala Madrasah</span>
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">NIP</span>
                  <input
                    value={pimpinan.nipKepala}
                    onChange={(e) => setPimpinan({ ...pimpinan, nipKepala: e.target.value })}
                    placeholder="NIP Kepala Madrasah"
                    className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                  />
                  <span className="mt-1 block text-xs text-[var(--text-muted)]">NIP Kepala Madrasah</span>
                </label>
              </div>

              <div className="flex justify-end border-t border-[var(--border-subtle)] px-5 py-3">
                <button
                  type="submit"
                  disabled={savePimpinanMut.isPending}
                  className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-[var(--primary)] px-5 text-xs font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer disabled:opacity-60"
                >
                  {savePimpinanMut.isPending ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}


export function MuridPindahKelasView() {
  const qc = useQueryClient();
  const { tahunPelajaranAktif, tahunOptions } = useLembagaProfil();

  const siswaQuery = useQuery({
    queryKey: ['admin', 'siswa', 'Aktif'],
    queryFn: () => api.listSiswa('Aktif'),
  });
  const kelasQuery = useQuery({
    queryKey: ['admin', 'lembaga', 'kelas'],
    queryFn: () => api.listLembagaKelas(),
  });

  const [jenisFilter, setJenisFilter] = useState('');
  const riwayatQuery = useQuery({
    queryKey: ['admin', 'siswa', 'riwayat', jenisFilter],
    queryFn: () => api.listSiswaRiwayat(jenisFilter ? { jenis: jenisFilter } : undefined),
  });

  const [siswaId, setSiswaId] = useState('');
  const [kelasTujuan, setKelasTujuan] = useState('');
  const [tahunPelajaran, setTahunPelajaran] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);

  const effectiveTahun = tahunPelajaran || tahunPelajaranAktif;
  const activeStudents = siswaQuery.data?.items ?? [];
  const selectedStudent = useMemo(
    () => activeStudents.find((s) => String(s.id) === siswaId) ?? null,
    [activeStudents, siswaId],
  );

  const kelasChoices = useMemo(() => {
    const items = kelasQuery.data?.items ?? [];
    return items.length > 0 ? items.map((k) => k.nama) : [...KELAS_OPTIONS];
  }, [kelasQuery.data?.items]);

  const targetKelasChoices = useMemo(
    () => kelasChoices.filter((k) => k !== selectedStudent?.kelas),
    [kelasChoices, selectedStudent?.kelas],
  );

  const pindahMut = useMutation({
    mutationFn: () =>
      api.pindahKelasSiswa({
        siswaId: Number(siswaId),
        kelasTujuan,
        tahunPelajaran: effectiveTahun,
        keterangan,
      }),
    onSuccess: (res) => {
      setNotice({ type: 'ok', text: res.message });
      setSiswaId('');
      setKelasTujuan('');
      setKeterangan('');
      void qc.invalidateQueries({ queryKey: ['admin'] });
      void qc.invalidateQueries({ queryKey: ['siswa'] });
    },
    onError: (err) => {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memindahkan kelas siswa.',
      });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!siswaId || !kelasTujuan) {
      setNotice({ type: 'err', text: 'Pilih siswa dan kelas tujuan terlebih dahulu.' });
      return;
    }
    pindahMut.mutate();
  };

  const riwayatList = riwayatQuery.data?.items ?? [];

  const handleCopy = () => {
    const headers = ['No', 'Tanggal', 'NIS', 'Nama Siswa', 'Jenis', 'Kelas Asal', 'Kelas Tujuan', 'Tahun', 'Keterangan'];
    const rows = riwayatList.map((r, i) => [
      String(i + 1),
      formatTanggalIndo(r.createdAt),
      r.nis || '-',
      r.namaSiswa,
      JENIS_RIWAYAT_LABELS[r.jenis] ?? r.jenis,
      r.kelasAsal || '-',
      r.kelasTujuan || '-',
      r.tahunPelajaran || '-',
      r.keterangan || '-',
    ]);
    void copyTsv(headers, rows).then((ok) => {
      if (!ok) return;
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    });
  };

  const handleExport = () => {
    const headers = ['No', 'Tanggal', 'NIS', 'Nama Siswa', 'Jenis', 'Kelas Asal', 'Kelas Tujuan', 'Tahun', 'Keterangan', 'Operator'];
    const rows = riwayatList.map((r, i) => [
      String(i + 1),
      formatTanggalIndo(r.createdAt),
      r.nis || '-',
      r.namaSiswa,
      JENIS_RIWAYAT_LABELS[r.jenis] ?? r.jenis,
      r.kelasAsal || '-',
      r.kelasTujuan || '-',
      r.tahunPelajaran || '-',
      r.keterangan || '-',
      r.actorNama || 'Admin',
    ]);
    downloadCsv('riwayat-perpindahan-siswa.csv', headers, rows);
  };

  const cols = useMemo<ColumnDef<SiswaRiwayatItem, unknown>[]>(
    () => [
      { id: 'no', header: 'No', enableSorting: false, cell: ({ row }) => row.index + 1 },
      {
        accessorKey: 'createdAt',
        header: 'Tanggal',
        cell: ({ row }) => <span className="whitespace-nowrap">{formatTanggalIndo(row.original.createdAt)}</span>,
      },
      { accessorKey: 'nis', header: 'NIS', cell: ({ row }) => row.original.nis || '-' },
      { accessorKey: 'namaSiswa', header: 'Nama Siswa' },
      {
        accessorKey: 'jenis',
        header: 'Jenis Mutasi',
        cell: ({ row }) => JENIS_RIWAYAT_LABELS[row.original.jenis] ?? row.original.jenis,
      },
      {
        id: 'perpindahan',
        header: 'Perubahan Kelas / Status',
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span>{row.original.kelasAsal || '-'}</span>
            <ArrowRight size={13} aria-hidden="true" className="text-[var(--text-muted)]" />
            <span className="font-medium text-[var(--text)]">{row.original.kelasTujuan || '-'}</span>
          </span>
        ),
      },
      {
        accessorKey: 'tahunPelajaran',
        header: 'Tahun Ajaran',
        cell: ({ row }) => row.original.tahunPelajaran || '-',
      },
      {
        accessorKey: 'keterangan',
        header: 'Keterangan',
        cell: ({ row }) => row.original.keterangan || '-',
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-4">
        <h1 className="text-[13px] font-medium">Pindah Kelas & Mutasi Siswa</h1>

        {notice ? (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-xl border px-4 py-3 text-center text-sm ${
              notice.type === 'ok'
                ? 'border-[var(--success)]/30 bg-[var(--success-bg)] text-[var(--success)]'
                : 'border-[var(--danger)]/30 bg-[var(--danger-bg)] text-[var(--danger)]'
            }`}
          >
            {notice.text}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <label htmlFor="pindah-siswa-id" className="block space-y-1.5 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Pilih Siswa Aktif *</span>
            <select
              id="pindah-siswa-id"
              value={siswaId}
              onChange={(e) => {
                setSiswaId(e.target.value);
                setKelasTujuan('');
              }}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            >
              <option value="">-- Pilih Siswa --</option>
              {activeStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.kelas}] {s.nama} ({s.nis || '-'})
                </option>
              ))}
            </select>
          </label>

          <label htmlFor="pindah-kelas-tujuan" className="block space-y-1.5 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">
              Kelas Tujuan * {selectedStudent ? `(Asal: ${selectedStudent.kelas})` : ''}
            </span>
            <select
              id="pindah-kelas-tujuan"
              value={kelasTujuan}
              onChange={(e) => setKelasTujuan(e.target.value)}
              disabled={!selectedStudent}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm disabled:opacity-50"
            >
              <option value="">-- Pilih Kelas Tujuan --</option>
              {targetKelasChoices.map((kls) => (
                <option key={kls} value={kls}>
                  {kls}
                </option>
              ))}
            </select>
          </label>

          <label htmlFor="pindah-tahun" className="block space-y-1.5 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Tahun Pelajaran</span>
            <select
              id="pindah-tahun"
              value={effectiveTahun}
              onChange={(e) => setTahunPelajaran(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            >
              {tahunOptions.map((th) => (
                <option key={th} value={th}>
                  {th}
                </option>
              ))}
            </select>
          </label>

          <label htmlFor="pindah-keterangan" className="block space-y-1.5 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Keterangan</span>
            <input
              id="pindah-keterangan"
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Alasan pindah rombel (opsional)"
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            />
          </label>

          <div className="md:col-span-2 lg:col-span-4 flex justify-end">
            <button
              type="submit"
              disabled={pindahMut.isPending}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              {pindahMut.isPending ? (
                <CircleNotch size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight size={16} aria-hidden="true" />
              )}
              <span>Proses Pindah Kelas</span>
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Riwayat Mutasi & Perpindahan Kelas</h2>
          <label htmlFor="filter-jenis-riwayat" className="flex items-center gap-2 text-xs">
            <span className="text-[var(--text-muted)]">Filter Jenis:</span>
            <select
              id="filter-jenis-riwayat"
              value={jenisFilter}
              onChange={(e) => setJenisFilter(e.target.value)}
              className="min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            >
              <option value="">Semua Riwayat</option>
              <option value="pindah_kelas">Pindah Kelas</option>
              <option value="naik_kelas">Naik Kelas</option>
              <option value="lulus">Kelulusan / Alumni</option>
              <option value="mutasi">Mutasi Keluar</option>
              <option value="aktif_kembali">Aktif Kembali</option>
            </select>
          </label>
        </div>

        <DataTable
          data={riwayatList}
          columns={cols}
          searchPlaceholder="Cari nama, NIS, atau kelas..."
          emptyMessage="Belum ada riwayat perpindahan atau mutasi siswa."
          toolbarLeft={
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <Copy size={14} aria-hidden="true" />
                <span>{copySuccess ? 'Tersalin!' : 'Salin'}</span>
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <FileXls size={14} aria-hidden="true" />
                <span>CSV</span>
              </button>
            </div>
          }
        />
      </section>
    </div>
  );
}

export function MuridNaikKelasView() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { tahunPelajaranAktif, tahunOptions } = useLembagaProfil();

  const siswaQuery = useQuery({
    queryKey: ['admin', 'siswa', 'Aktif'],
    queryFn: () => api.listSiswa('Aktif'),
  });
  const kelasQuery = useQuery({
    queryKey: ['admin', 'lembaga', 'kelas'],
    queryFn: () => api.listLembagaKelas(),
  });

  const kelasChoices = useMemo(() => {
    const items = kelasQuery.data?.items ?? [];
    return items.length > 0 ? items.map((k) => k.nama) : [...KELAS_OPTIONS];
  }, [kelasQuery.data?.items]);

  const [kelasAsal, setKelasAsal] = useState('');
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<'naik_kelas' | 'lulus'>('naik_kelas');
  const [kelasTujuan, setKelasTujuan] = useState('');
  const [tahunPelajaran, setTahunPelajaran] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const effectiveKelasAsal = kelasAsal || kelasChoices[0] || '';
  const effectiveTahun = tahunPelajaran || tahunPelajaranAktif;

  const visibleStudents = useMemo(() => {
    const all = siswaQuery.data?.items ?? [];
    const needle = search.trim().toLowerCase();
    return all.filter((s) => {
      if (effectiveKelasAsal && s.kelas !== effectiveKelasAsal) return false;
      if (!needle) return true;
      return (
        s.nama.toLowerCase().includes(needle) ||
        s.nis.toLowerCase().includes(needle) ||
        s.nisn.toLowerCase().includes(needle)
      );
    });
  }, [siswaQuery.data?.items, effectiveKelasAsal, search]);

  const visibleIdSet = useMemo(() => new Set(visibleStudents.map((s) => s.id)), [visibleStudents]);
  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => visibleIdSet.has(id)),
    [selectedIds, visibleIdSet],
  );

  const allSelected = visibleStudents.length > 0 && activeSelectedIds.length === visibleStudents.length;
  const someSelected = activeSelectedIds.length > 0 && !allSelected;

  const masterCheckboxRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (masterCheckboxRef.current) {
      masterCheckboxRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  const toggleAllVisible = () => {
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIdSet.has(id)));
      return;
    }
    setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleStudents.map((s) => s.id)])));
  };

  const toggleOne = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const naikMut = useMutation({
    mutationFn: () =>
      api.naikKelasSiswa({
        siswaIds: activeSelectedIds,
        mode,
        kelasTujuan: mode === 'naik_kelas' ? kelasTujuan : '',
        tahunPelajaran: effectiveTahun,
        keterangan:
          keterangan.trim() ||
          (mode === 'lulus' ? 'Kelulusan tingkat akhir' : `Kenaikan kelas ${effectiveTahun}`),
      }),
    onSuccess: (res) => {
      setNotice({ type: 'ok', text: res.message });
      setSelectedIds([]);
      setKeterangan('');
      void qc.invalidateQueries({ queryKey: ['admin'] });
      void qc.invalidateQueries({ queryKey: ['siswa'] });
    },
    onError: (err) => {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memproses kenaikan kelas.',
      });
    },
  });

  const handleProcess = async () => {
    setNotice(null);
    if (activeSelectedIds.length === 0) {
      setNotice({ type: 'err', text: 'Centang minimal 1 siswa terlebih dahulu.' });
      return;
    }
    if (mode === 'naik_kelas' && !kelasTujuan) {
      setNotice({ type: 'err', text: 'Pilih kelas tujuan kenaikan terlebih dahulu.' });
      return;
    }

    const ok = await confirm({
      title: mode === 'lulus' ? 'Luluskan siswa terpilih?' : 'Naikkan kelas siswa terpilih?',
      description:
        mode === 'lulus'
          ? `Sebanyak ${activeSelectedIds.length} siswa akan diubah statusnya menjadi Alumni.`
          : `Sebanyak ${activeSelectedIds.length} siswa dari ${effectiveKelasAsal} akan dipindahkan ke kelas ${kelasTujuan}.`,
      confirmLabel: mode === 'lulus' ? 'Ya, Luluskan' : 'Ya, Naikkan Kelas',
    });

    if (ok) {
      naikMut.mutate();
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-5">
        <h1 className="text-[13px] font-medium">Kenaikan Kelas & Kelulusan Massal</h1>

        {notice ? (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-xl border px-4 py-3 text-center text-sm ${
              notice.type === 'ok'
                ? 'border-[var(--success)]/30 bg-[var(--success-bg)] text-[var(--success)]'
                : 'border-[var(--danger)]/30 bg-[var(--danger-bg)] text-[var(--danger)]'
            }`}
          >
            {notice.text}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
          <label htmlFor="naik-kelas-asal" className="block space-y-1.5 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Kelas Asal</span>
            <select
              id="naik-kelas-asal"
              value={effectiveKelasAsal}
              onChange={(e) => {
                setKelasAsal(e.target.value);
                setKelasTujuan('');
              }}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            >
              {kelasChoices.map((kls) => (
                <option key={kls} value={kls}>
                  {kls}
                </option>
              ))}
            </select>
          </label>

          <label htmlFor="naik-mode" className="block space-y-1.5 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Jenis Proses</span>
            <select
              id="naik-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as 'naik_kelas' | 'lulus')}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            >
              <option value="naik_kelas">Naik Kelas (Pindah Tingkat)</option>
              <option value="lulus">Luluskan Menjadi Alumni</option>
            </select>
          </label>

          {mode === 'naik_kelas' ? (
            <label htmlFor="naik-kelas-tujuan" className="block space-y-1.5 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Kelas Tujuan</span>
              <select
                id="naik-kelas-tujuan"
                value={kelasTujuan}
                onChange={(e) => setKelasTujuan(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
              >
                <option value="">-- Pilih Kelas Tujuan --</option>
                {kelasChoices
                  .filter((kls) => kls !== effectiveKelasAsal)
                  .map((kls) => (
                    <option key={kls} value={kls}>
                      {kls}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            <div className="block space-y-1.5 text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Status Akhir</span>
              <div className="flex min-h-[44px] items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)]/40 px-3 text-sm font-medium">
                Alumni (Lulus)
              </div>
            </div>
          )}

          <label htmlFor="naik-tahun" className="block space-y-1.5 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Tahun Pelajaran</span>
            <select
              id="naik-tahun"
              value={effectiveTahun}
              onChange={(e) => setTahunPelajaran(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            >
              {tahunOptions.map((th) => (
                <option key={th} value={th}>
                  {th}
                </option>
              ))}
            </select>
          </label>

          <label htmlFor="naik-keterangan" className="block space-y-1.5 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Catatan</span>
            <input
              id="naik-keterangan"
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Opsional, misal SK Kenaikan"
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            />
          </label>
        </div>

        <div className="-mx-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-5 pt-4">
          <search className="relative w-full sm:w-72">
            <MagnifyingGlass
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau NIS siswa..."
              aria-label="Cari siswa untuk kenaikan kelas"
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] pl-9 pr-3 text-sm"
            />
          </search>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Terpilih: <strong className="text-[var(--text)]">{activeSelectedIds.length}</strong> dari{' '}
              {visibleStudents.length} siswa aktif
            </span>
            <button
              type="button"
              disabled={activeSelectedIds.length === 0 || naikMut.isPending}
              onClick={() => void handleProcess()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              {naikMut.isPending ? (
                <CircleNotch size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <GraduationCap size={16} aria-hidden="true" />
              )}
              <span>
                {mode === 'lulus'
                  ? `Luluskan (${activeSelectedIds.length})`
                  : `Naikkan Kelas (${activeSelectedIds.length})`}
              </span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--surface-muted)]/50 text-xs text-[var(--text-muted)]">
              <tr>
                <th className="w-12 px-3 py-2">
                  <label className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center cursor-pointer">
                    <input
                      ref={masterCheckboxRef}
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAllVisible}
                      aria-label="Pilih semua siswa di daftar"
                      className="h-5 w-5 rounded accent-[var(--primary)] cursor-pointer"
                    />
                  </label>
                </th>
                <th className="px-3 py-3 font-medium">No</th>
                <th className="px-3 py-3 font-medium">NIS</th>
                <th className="px-3 py-3 font-medium">NISN</th>
                <th className="px-3 py-3 font-medium">Nama Siswa</th>
                <th className="px-3 py-3 font-medium">Kelas Saat Ini</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {visibleStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">
                    Tidak ada siswa aktif pada rombel {effectiveKelasAsal || 'ini'}.
                  </td>
                </tr>
              ) : (
                visibleStudents.map((s, idx) => {
                  const checked = activeSelectedIds.includes(s.id);
                  return (
                    <tr
                      key={s.id}
                      className={checked ? 'bg-[var(--primary)]/5' : 'hover:bg-[var(--surface-muted)]/25'}
                    >
                      <td className="px-3 py-1.5">
                        <label className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOne(s.id)}
                            aria-label={`Pilih ${s.nama}`}
                            className="h-5 w-5 rounded accent-[var(--primary)] cursor-pointer"
                          />
                        </label>
                      </td>
                      <td className="px-3 py-3">{idx + 1}</td>
                      <td className="px-3 py-3">{s.nis || '-'}</td>
                      <td className="px-3 py-3">{s.nisn || '-'}</td>
                      <td className="px-3 py-3 font-medium">{s.nama}</td>
                      <td className="px-3 py-3">{s.jk}</td>
                      <td className="px-3 py-3">{s.kelas}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function MuridAlumniView() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { tahunPelajaranAktif } = useLembagaProfil();

  const siswaQuery = useQuery({
    queryKey: ['admin', 'siswa'],
    queryFn: () => api.listSiswa(),
  });
  const kelasQuery = useQuery({
    queryKey: ['admin', 'lembaga', 'kelas'],
    queryFn: () => api.listLembagaKelas(),
  });

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Alumni' | 'Mutasi'>('ALL');
  const [copySuccess, setCopySuccess] = useState(false);
  const [reactivateTarget, setReactivateTarget] = useState<SiswaItem | null>(null);
  const [reactivateKelas, setReactivateKelas] = useState('');
  const [reactivateNote, setReactivateNote] = useState('');

  const kelasChoices = useMemo(() => {
    const items = kelasQuery.data?.items ?? [];
    return items.length > 0 ? items.map((k) => k.nama) : [...KELAS_OPTIONS];
  }, [kelasQuery.data?.items]);

  const allNonAktif = useMemo(
    () => (siswaQuery.data?.items ?? []).filter((s) => s.status === 'Alumni' || s.status === 'Mutasi'),
    [siswaQuery.data?.items],
  );

  const filteredItems = useMemo(() => {
    if (statusFilter === 'ALL') return allNonAktif;
    return allNonAktif.filter((s) => s.status === statusFilter);
  }, [allNonAktif, statusFilter]);

  const statusMut = useMutation({
    mutationFn: ({
      id,
      status,
      kelas,
      keterangan,
    }: {
      id: number;
      status: 'Aktif' | 'Mutasi' | 'Alumni';
      kelas?: string;
      keterangan?: string;
    }) =>
      api.updateSiswaStatus(id, {
        status,
        kelas,
        tahunPelajaran: tahunPelajaranAktif,
        keterangan,
      }),
    onSuccess: () => {
      setReactivateTarget(null);
      setReactivateNote('');
      void qc.invalidateQueries({ queryKey: ['admin'] });
      void qc.invalidateQueries({ queryKey: ['siswa'] });
    },
  });

  const delMut = useMutation({
    mutationFn: (id: number) => api.deleteSiswa(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin'] });
      void qc.invalidateQueries({ queryKey: ['siswa'] });
    },
  });

  const handleCopy = () => {
    const headers = ['No', 'Kelas Terakhir', 'NIS', 'NISN', 'Nama', 'Status'];
    const rows = filteredItems.map((s, i) => [
      String(i + 1),
      s.kelas,
      s.nis || '-',
      s.nisn || '-',
      s.nama,
      s.status,
    ]);
    void copyTsv(headers, rows).then((ok) => {
      if (!ok) return;
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    });
  };

  const handleExport = () => {
    const headers = ['No', 'Kelas Terakhir', 'NIS', 'NISN', 'Nama', 'Status'];
    const rows = filteredItems.map((s, i) => [
      String(i + 1),
      s.kelas,
      s.nis || '-',
      s.nisn || '-',
      s.nama,
      s.status,
    ]);
    downloadCsv('data-alumni-mutasi.csv', headers, rows);
  };

  const cols = useMemo<ColumnDef<SiswaItem, unknown>[]>(
    () => [
      { id: 'no', header: 'No', enableSorting: false, cell: ({ row }) => row.index + 1 },
      { accessorKey: 'kelas', header: 'Kelas Terakhir' },
      { accessorKey: 'nis', header: 'NIS', cell: ({ row }) => row.original.nis || '-' },
      { accessorKey: 'nisn', header: 'NISN', cell: ({ row }) => row.original.nisn || '-' },
      { accessorKey: 'nama', header: 'Nama Siswa' },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span
            className={`font-medium ${
              row.original.status === 'Alumni' ? 'text-[var(--primary)]' : 'text-fern-700 dark:text-fern-300'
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
            label={`Aksi alumni ${row.original.nama}`}
            actions={[
              {
                label: 'Aktifkan Kembali',
                icon: <ArrowCounterClockwise size={15} aria-hidden="true" />,
                onSelect: () => {
                  setReactivateTarget(row.original);
                  setReactivateKelas(row.original.kelas || kelasChoices[0] || '');
                  setReactivateNote('Diaktifkan kembali dari data alumni/mutasi');
                },
              },
              ...(row.original.status === 'Mutasi'
                ? [
                    {
                      label: 'Catat sebagai Alumni',
                      icon: <GraduationCap size={15} aria-hidden="true" />,
                      onSelect: async () => {
                        const yakin = await confirm({
                          title: 'Ubah status ke Alumni?',
                          description: `Status "${row.original.nama}" akan diperbarui menjadi Alumni.`,
                        });
                        if (yakin) {
                          statusMut.mutate({
                            id: row.original.id,
                            status: 'Alumni',
                            keterangan: 'Pembaruan status dari Mutasi ke Alumni',
                          });
                        }
                      },
                    },
                  ]
                : []),
              {
                label: 'Hapus Permanen',
                danger: true,
                disabled: delMut.isPending,
                icon: <Trash size={15} aria-hidden="true" />,
                onSelect: async () => {
                  const yakin = await confirm({
                    title: 'Hapus permanen data alumni/mutasi?',
                    description: `Data "${row.original.nama}" akan dihapus permanen dari database.`,
                  });
                  if (yakin) {
                    delMut.mutate(row.original.id);
                  }
                },
              },
            ]}
          >
            <button
              type="button"
              onClick={() => {
                setReactivateTarget(row.original);
                setReactivateKelas(row.original.kelas || kelasChoices[0] || '');
                setReactivateNote('Diaktifkan kembali dari data alumni/mutasi');
              }}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[var(--primary)] px-2.5 text-xs font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <ArrowCounterClockwise size={13} aria-hidden="true" />
              <span>Aktifkan</span>
            </button>
            <button
              type="button"
              disabled={delMut.isPending}
              onClick={async () => {
                const yakin = await confirm({
                  title: 'Hapus permanen data alumni/mutasi?',
                  description: `Data "${row.original.nama}" akan dihapus permanen dari database.`,
                });
                if (yakin) {
                  delMut.mutate(row.original.id);
                }
              }}
              aria-label={`Hapus ${row.original.nama}`}
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-md border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
            >
              <Trash size={14} aria-hidden="true" />
            </button>
          </TableRowActions>
        ),
      },
    ],
    [confirm, delMut, kelasChoices, statusMut],
  );

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[13px] font-medium">Data Alumni & Mutasi Siswa</h1>
          <label htmlFor="filter-status-alumni" className="flex items-center gap-2 text-xs">
            <span className="font-medium text-[var(--text-muted)]">Tampilkan:</span>
            <select
              id="filter-status-alumni"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'Alumni' | 'Mutasi')}
              className="min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            >
              <option value="ALL">Alumni & Mutasi ({allNonAktif.length})</option>
              <option value="Alumni">
                Hanya Alumni ({allNonAktif.filter((s) => s.status === 'Alumni').length})
              </option>
              <option value="Mutasi">
                Hanya Mutasi ({allNonAktif.filter((s) => s.status === 'Mutasi').length})
              </option>
            </select>
          </label>
        </div>

        <DataTable
          data={filteredItems}
          columns={cols}
          searchPlaceholder="Cari nama, NIS, atau kelas terakhir..."
          emptyMessage="Belum ada siswa berstatus Alumni atau Mutasi."
          toolbarLeft={
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <Copy size={14} aria-hidden="true" />
                <span>{copySuccess ? 'Tersalin!' : 'Salin'}</span>
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
              >
                <FileXls size={14} aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            </div>
          }
        />
      </section>

      <ModalDialog
        open={reactivateTarget !== null}
        onClose={() => setReactivateTarget(null)}
        title="Aktifkan Kembali Siswa"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!reactivateTarget) return;
            statusMut.mutate({
              id: reactivateTarget.id,
              status: 'Aktif',
              kelas: reactivateKelas,
              keterangan: reactivateNote,
            });
          }}
          className="space-y-4"
        >
          <label htmlFor="reactivate-kelas" className="block space-y-1.5 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Tempatkan di Kelas</span>
            <select
              id="reactivate-kelas"
              value={reactivateKelas}
              onChange={(e) => setReactivateKelas(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            >
              {kelasChoices.map((kls) => (
                <option key={kls} value={kls}>
                  {kls}
                </option>
              ))}
            </select>
          </label>

          <label htmlFor="reactivate-note" className="block space-y-1.5 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Keterangan</span>
            <input
              id="reactivate-note"
              value={reactivateNote}
              onChange={(e) => setReactivateNote(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm"
            />
          </label>

          <div className="-mx-4 flex justify-end gap-2 border-t border-[var(--border-subtle)] px-4 pt-3 sm:-mx-6 sm:px-6">
            <button
              type="button"
              onClick={() => setReactivateTarget(null)}
              className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={statusMut.isPending}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              {statusMut.isPending ? <CircleNotch size={16} className="animate-spin" aria-hidden="true" /> : null}
              <span>Aktifkan</span>
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

