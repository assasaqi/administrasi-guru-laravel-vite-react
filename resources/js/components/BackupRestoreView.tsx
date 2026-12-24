import {
  Archive,
  ArrowCounterClockwise,
  CircleNotch,
  CloudArrowUp,
  Database,
  DownloadSimple,
  Trash,
} from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useMemo, useState, type DragEvent } from 'react';
import { api, type BackupItem } from '../lib/api';
import { useConfirm } from './ConfirmDialog';
import { DataTable } from './DataTable';
import { ModalDialog } from './ModalDialog';

const TYPE_LABEL: Record<BackupItem['type'], string> = {
  admin: 'DB Admin',
  guru: 'DB Guru',
  auto: 'Otomatis (sebelum restore)',
};

const SCOPE_HINT: Record<'admin' | 'guru', string> = {
  admin:
    'data admin (profil madrasah, akun pengguna, data guru, siswa & riwayatnya, kelas, mapel, jam belajar, kalender pendidikan, jadwal mengajar, checklist supervisi) beserta foto profil. Data akun guru tidak diubah.',
  guru:
    'data akun guru (RPE, program tahunan & semester, perangkat, perencanaan, jurnal, presensi, bahan ajar, LKPD, penilaian, catatan wali kelas) beserta dokumen unggahan. Data admin tidak diubah.',
};

const TYPE_BADGE: Record<BackupItem['type'], string> = {
  admin: 'bg-sky-100 text-sky-800',
  guru: 'bg-emerald-100 text-emerald-800',
  auto: 'bg-amber-100 text-amber-800',
};

function formatUkuran(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(2)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function formatTanggal(value: string): string {
  const date = new Date(value.trim().replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('id-ID', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function BackupRestoreView() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const query = useQuery({
    queryKey: ['admin', 'backup'],
    queryFn: () => api.listBackups(),
  });

  const items = query.data?.items ?? [];

  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreMode, setRestoreMode] = useState<'pilih' | 'unggah'>('unggah');
  const [selectedName, setSelectedName] = useState('');
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoreErr, setRestoreErr] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);

  const refreshList = () => {
    void qc.invalidateQueries({ queryKey: ['admin', 'backup'] });
  };

  const backupMut = useMutation({
    mutationFn: (scope: 'admin' | 'guru') => api.createBackup(scope),
    onSuccess: (res) => {
      setNotice({ tone: 'success', text: res.message });
      refreshList();
    },
    onError: (err) => {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Gagal membuat backup.',
      });
    },
  });

  const deleteMut = useMutation({
    mutationFn: (filename: string) => api.deleteBackup(filename),
    onSuccess: (res) => {
      setNotice({ tone: 'success', text: res.message });
      refreshList();
    },
    onError: (err) => {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus file backup.',
      });
    },
  });

  const restoreMut = useMutation({
    mutationFn: (payload: { filename?: string; file?: File }) => api.restoreBackup(payload),
    onSuccess: (res) => {
      setRestoreOpen(false);
      setRestoreErr('');
      setNotice({ tone: 'success', text: res.message });
      // Seluruh data aplikasi dapat berubah setelah restore.
      void qc.invalidateQueries();
    },
    onError: (err) => {
      setRestoreErr(
        err instanceof Error ? err.message : 'Restore gagal. Periksa kembali file backup.',
      );
    },
  });

  const openRestore = () => {
    setRestoreMode('unggah');
    setSelectedName(items[0]?.name ?? '');
    setRestoreFile(null);
    setRestoreErr('');
    setDragActive(false);
    setFileInputKey((key) => key + 1);
    restoreMut.reset();
    setRestoreOpen(true);
  };

  const closeRestore = () => {
    if (restoreMut.isPending) return;
    setRestoreOpen(false);
    setRestoreErr('');
    setDragActive(false);
  };

  const terimaFile = (file: File | null) => {
    if (!file) return;
    if (!/\.(zip|sql)$/i.test(file.name)) {
      setRestoreFile(null);
      setRestoreErr('Format file harus .zip atau .sql.');
      return;
    }
    if (file.size <= 0) {
      setRestoreFile(null);
      setRestoreErr('File backup kosong.');
      return;
    }
    if (file.size > 256 * 1024 * 1024) {
      setRestoreFile(null);
      setRestoreErr('Ukuran file backup maksimal 256 MB.');
      return;
    }
    setRestoreFile(file);
    setRestoreErr('');
    setRestoreMode('unggah');
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (restoreMut.isPending) return;
    terimaFile(e.dataTransfer.files?.[0] ?? null);
  };

  const handleDelete = async (item: BackupItem) => {
    const yakin = await confirm({
      title: 'Hapus file backup?',
      description: `File backup "${item.name}" akan dihapus permanen.`,
      confirmLabel: 'Hapus',
    });
    if (yakin) deleteMut.mutate(item.name);
  };

  const selectedItem = items.find((item) => item.name === selectedName);
  const restoreTargetType = restoreMode === 'pilih' ? selectedItem?.type : undefined;

  const submitRestore = async () => {
    setRestoreErr('');
    if (restoreMode === 'pilih') {
      if (!selectedName) {
        setRestoreErr('Pilih backup yang akan dipulihkan.');
        return;
      }
    } else if (!restoreFile) {
      setRestoreErr('Pilih file backup (.zip atau .sql) terlebih dahulu.');
      return;
    }

    const target =
      restoreMode === 'pilih' ? selectedName : restoreFile?.name ?? 'file backup';
    const yakin = await confirm({
      title: 'Pulihkan data dari backup?',
      description: `Data saat ini akan ditimpa dengan ${target}. Sistem otomatis membuat cadangan sebelum proses restore.`,
      confirmLabel: 'Restore',
      cancelLabel: 'Batal',
    });
    if (!yakin) return;

    if (restoreMode === 'pilih') {
      restoreMut.mutate({ filename: selectedName });
    } else if (restoreFile) {
      restoreMut.mutate({ file: restoreFile });
    }
  };

  const cols = useMemo<ColumnDef<BackupItem, unknown>[]>(
    () => [
      {
        id: 'nomor',
        header: 'No',
        enableSorting: false,
        meta: { printWidth: '6%' },
        cell: ({ row }) => <span className="tabular-nums">{row.index + 1}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama Backup',
        cell: ({ row }) => (
          <div className="min-w-[210px] space-y-1">
            <div className="break-all font-medium text-[var(--text)]">{row.original.name}</div>
            <span
              className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                TYPE_BADGE[row.original.type]
              }`}
            >
              {TYPE_LABEL[row.original.type]}
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'size',
        header: 'Ukuran',
        cell: ({ row }) => (
          <span className="whitespace-nowrap tabular-nums">{formatUkuran(row.original.size)}</span>
        ),
      },
      {
        accessorKey: 'modifiedAt',
        header: 'Tanggal',
        cell: ({ row }) => (
          <span className="whitespace-nowrap tabular-nums">{formatTanggal(row.original.modifiedAt)}</span>
        ),
      },
      {
        id: 'aksi',
        header: 'Aksi',
        enableSorting: false,
        meta: { printHidden: true },
        cell: ({ row }) => {
          const item = row.original;
          const deleting = deleteMut.isPending && deleteMut.variables === item.name;
          return (
            <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
              <a
                href={api.backupDownloadUrl(item.name)}
                download={item.name}
                aria-label={`Download ${item.name}`}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[var(--primary)] px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-[var(--primary-hover)]"
              >
                <DownloadSimple size={14} weight="bold" aria-hidden="true" />
                <span>Download</span>
              </a>
              <button
                type="button"
                onClick={() => void handleDelete(item)}
                disabled={deleting}
                aria-label={`Hapus ${item.name}`}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[var(--danger)] px-2.5 text-[11px] font-medium text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                {deleting ? (
                  <CircleNotch size={14} weight="bold" className="animate-spin" aria-hidden="true" />
                ) : (
                  <Trash size={14} weight="bold" aria-hidden="true" />
                )}
                <span>Del</span>
              </button>
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMut.isPending, deleteMut.variables, items],
  );

  const busyBackup = backupMut.isPending;
  const pendingScope = backupMut.variables;
  const restoreHint =
    restoreTargetType === 'admin'
      ? `Restore menimpa ${SCOPE_HINT.admin}`
      : restoreTargetType === 'guru'
        ? `Restore menimpa ${SCOPE_HINT.guru}`
        : restoreTargetType === 'auto'
          ? 'Restore menimpa seluruh data admin dan akun guru beserta berkas unggahannya. Sistem otomatis membuat cadangan sebelum proses restore.'
          : 'Restore menimpa data yang terkandung dalam file backup. Sistem otomatis membuat cadangan sebelum proses restore.';

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] space-y-4 sm:p-5 sm:space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 max-sm:flex-col max-sm:items-center max-sm:text-center">
          <div className="space-y-0.5">
            <h1 className="text-lg font-semibold text-[var(--text)] sm:text-xl">Backup/Restore</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Database Admin &amp; Database Guru
            </p>
          </div>
          <div className="action-row-scroll max-sm:mx-auto">
            <button
              type="button"
              onClick={openRestore}
              disabled={busyBackup || restoreMut.isPending}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer sm:text-sm"
            >
              <ArrowCounterClockwise size={16} weight="bold" aria-hidden="true" />
              <span>Restore</span>
            </button>
            <button
              type="button"
              onClick={() => backupMut.mutate('admin')}
              disabled={busyBackup || restoreMut.isPending}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer sm:text-sm"
            >
              {busyBackup && pendingScope === 'admin' ? (
                <CircleNotch size={16} weight="bold" className="animate-spin" aria-hidden="true" />
              ) : (
                <Database size={16} weight="bold" aria-hidden="true" />
              )}
              <span>{busyBackup && pendingScope === 'admin' ? 'Memproses...' : 'Backup DB Admin'}</span>
            </button>
            <button
              type="button"
              onClick={() => backupMut.mutate('guru')}
              disabled={busyBackup || restoreMut.isPending}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer sm:text-sm"
            >
              {busyBackup && pendingScope === 'guru' ? (
                <CircleNotch size={16} weight="bold" className="animate-spin" aria-hidden="true" />
              ) : (
                <Archive size={16} weight="bold" aria-hidden="true" />
              )}
              <span>{busyBackup && pendingScope === 'guru' ? 'Memproses...' : 'Backup DB Guru'}</span>
            </button>
          </div>
        </div>

        {notice ? (
          <div
            role={notice.tone === 'error' ? 'alert' : 'status'}
            className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed sm:text-sm ${
              notice.tone === 'error'
                ? 'border-[var(--danger)]/30 bg-[var(--danger-bg)] text-[var(--danger)]'
                : 'border-[var(--success)]/30 bg-[var(--success-bg)] text-[var(--success)]'
            }`}
          >
            {notice.text}
          </div>
        ) : null}

        {query.error ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs text-[var(--danger)] sm:text-sm"
          >
            {query.error instanceof Error
              ? query.error.message
              : 'Gagal memuat daftar file backup.'}
          </div>
        ) : null}

        <DataTable
          data={items}
          columns={cols}
          searchPlaceholder="Cari nama file backup..."
          emptyMessage={
            query.isLoading
              ? 'Memuat daftar backup...'
              : 'Belum ada file backup. Klik "Backup DB Admin" atau "Backup DB Guru" untuk membuat backup.'
          }
          pageSizeOptions={[10, 25, 50, 100]}
        />
      </section>

      <ModalDialog
        open={restoreOpen}
        onClose={closeRestore}
        title="Restore Backup"
        closeVariant="danger"
      >
        <div className="space-y-3">
          {restoreMode === 'unggah' ? (
            <>
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!restoreMut.isPending) setDragActive(true);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragActive(false);
                }}
                onDrop={handleDrop}
                className={`flex min-h-[170px] cursor-pointer flex-col items-center justify-center gap-2.5 rounded-md border-2 border-dashed px-4 py-6 text-center transition-colors focus-within:ring-2 focus-within:ring-[var(--primary)]/30 ${
                  dragActive
                    ? 'border-[var(--primary)] bg-[var(--nav-active-bg)]'
                    : 'border-[#c5cad2] bg-[var(--surface)] hover:border-[var(--primary)]/60 hover:bg-[var(--surface-muted)]/60'
                }`}
              >
                <span className="text-sm font-bold text-[#a3a9b3] sm:text-base">
                  Tarik file ke sini atau klik untuk memilih
                </span>
                <CloudArrowUp
                  size={64}
                  weight="fill"
                  aria-hidden="true"
                  className={dragActive ? 'text-[var(--primary)]' : 'text-[#b9bec6]'}
                />
                <span className="text-[11px] text-[var(--text-muted)]">
                  File backup (.zip atau .sql, maks. 256 MB, diunggah bertahap otomatis)
                </span>
                <input
                  key={fileInputKey}
                  type="file"
                  accept=".zip,.sql,application/zip,application/sql"
                  disabled={restoreMut.isPending}
                  onChange={(e) => terimaFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>

              {restoreFile ? (
                <p className="text-xs text-[var(--text)]">
                  File dipilih: <span className="font-semibold">{restoreFile.name}</span> (
                  {formatUkuran(restoreFile.size)})
                </p>
              ) : null}

              {items.length > 0 ? (
                <p className="text-center text-xs text-[var(--text-muted)]">
                  Atau{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setRestoreMode('pilih');
                      setRestoreErr('');
                    }}
                    className="font-semibold text-[var(--primary)] underline underline-offset-2 hover:text-[var(--primary-hover)] cursor-pointer"
                  >
                    pilih dari daftar backup tersimpan
                  </button>
                </p>
              ) : null}
            </>
          ) : (
            <>
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-[var(--text-muted)]">Pilih file backup</span>
                <select
                  value={selectedName}
                  onChange={(e) => {
                    setSelectedName(e.target.value);
                    setRestoreErr('');
                  }}
                  disabled={items.length === 0}
                  className="w-full min-h-[44px] rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-sm"
                >
                  {items.length === 0 ? (
                    <option value="">Belum ada file backup</option>
                  ) : (
                    items.map((item) => (
                      <option key={item.name} value={item.name}>
                        {item.name} — {formatUkuran(item.size)} — {formatTanggal(item.modifiedAt)}
                      </option>
                    ))
                  )}
                </select>
              </label>
              <p className="text-center text-xs text-[var(--text-muted)]">
                Atau{' '}
                <button
                  type="button"
                  onClick={() => {
                    setRestoreMode('unggah');
                    setRestoreErr('');
                  }}
                  className="font-semibold text-[var(--primary)] underline underline-offset-2 hover:text-[var(--primary-hover)] cursor-pointer"
                >
                  unggah file dari perangkat
                </button>
              </p>
            </>
          )}

          {restoreErr ? (
            <p role="alert" className="text-xs text-[var(--danger)] sm:text-sm">
              {restoreErr}
            </p>
          ) : null}

          <div className="-mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-4 pt-3 sm:-mx-6 sm:px-6">
            <p className="max-w-xl text-[11px] leading-relaxed text-[var(--text-muted)]">
              {restoreHint}
            </p>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => void submitRestore()}
                disabled={
                  restoreMut.isPending ||
                  (restoreMode === 'pilih' ? !selectedName : !restoreFile)
                }
                className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[var(--primary)] px-4 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                {restoreMut.isPending ? (
                  <CircleNotch size={16} weight="bold" className="animate-spin" aria-hidden="true" />
                ) : (
                  <ArrowCounterClockwise size={16} weight="bold" aria-hidden="true" />
                )}
                <span>{restoreMut.isPending ? 'Memulihkan...' : 'Restore'}</span>
              </button>
              <button
                type="button"
                onClick={closeRestore}
                disabled={restoreMut.isPending}
                className="min-h-[40px] rounded-md bg-[var(--danger)] px-4 text-sm font-medium text-white hover:brightness-110 disabled:opacity-60 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
