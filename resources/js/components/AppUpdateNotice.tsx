import { Check } from '@phosphor-icons/react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  fetchRemoteRelease,
  getCurrentRelease,
  getSeenReleaseVersion,
  markReleaseVersionSeen,
  SW_UPDATE_EVENT,
  type AppReleaseInfo,
} from '../lib/appRelease';
import { STRICT_MODAL_PROPS } from '../lib/dialog';

const CHECK_INTERVAL_MS = 5 * 60 * 1000;

interface UpdateNoticeState {
  release: AppReleaseInfo;
  needsReload: boolean;
}

export function AppUpdateNotice() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const allowCloseRef = useRef(false);
  const acknowledgedVersionRef = useRef<string | null>(null);
  const titleId = useId();
  const [notice, setNotice] = useState<UpdateNoticeState | null>(null);
  const [updating, setUpdating] = useState(false);

  const checkForUpdates = useCallback(async () => {
    const current = getCurrentRelease();
    const remote = await fetchRemoteRelease();

    if (remote && remote.version !== current.version) {
      setNotice({ release: remote, needsReload: true });
      return;
    }

    const active = remote ?? current;
    const seen = getSeenReleaseVersion();
    if (
      seen !== active.version &&
      acknowledgedVersionRef.current !== active.version
    ) {
      setNotice((prev) => prev ?? { release: active, needsReload: false });
    }
  }, []);

  useEffect(() => {
    void checkForUpdates();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates();
      }
    };
    const handleFocus = () => {
      void checkForUpdates();
    };
    const handleSwUpdate = () => {
      void checkForUpdates();
    };

    const timer = window.setInterval(() => {
      void checkForUpdates();
    }, CHECK_INTERVAL_MS);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener(SW_UPDATE_EVENT, handleSwUpdate);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener(SW_UPDATE_EVENT, handleSwUpdate);
    };
  }, [checkForUpdates]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (notice && !dialog.open) {
      allowCloseRef.current = false;
      dialog.showModal();
    } else if (!notice && dialog.open) {
      allowCloseRef.current = true;
      dialog.close();
    }
  }, [notice]);

  const handleConfirmUpdate = async () => {
    if (!notice || updating) return;
    const targetVersion = notice.release.version;
    allowCloseRef.current = true;
    acknowledgedVersionRef.current = targetVersion;
    markReleaseVersionSeen(targetVersion);
    if (!notice.needsReload) {
      setNotice(null);
      return;
    }
    setUpdating(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        await Promise.race([
          reg?.update() ?? Promise.resolve(),
          new Promise((resolve) => window.setTimeout(resolve, 1500)),
        ]);
      }
    } catch {
      // Abaikan kegagalan update SW dan langsung muat ulang halaman.
    }
    window.location.reload();
  };

  return (
    <dialog
      ref={dialogRef}
      {...STRICT_MODAL_PROPS}
      onCancel={(event) => {
        event.preventDefault();
      }}
      onClose={() => {
        const dialog = dialogRef.current;
        if (dialog) dialog.returnValue = '';
        if (!allowCloseRef.current && notice && dialog && !dialog.open) {
          try {
            dialog.showModal();
          } catch {
            // Abaikan bila dialog belum siap dibuka ulang pada siklus yang sama.
          }
        }
      }}
      aria-labelledby={titleId}
      className="no-print m-auto max-h-[85dvh] w-[min(380px,calc(100dvw-24px))] overflow-hidden overscroll-contain rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-2xl backdrop:bg-[var(--overlay)] backdrop:backdrop-blur-[2px]"
    >
      {notice ? (
        <div className="flex max-h-[85dvh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
            <h1 id={titleId} className="text-base font-semibold text-[var(--text)]">
              Pembaruan Tersedia
            </h1>
            <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
              Versi {notice.release.version}
            </span>
          </div>

          {notice.release.highlights.length > 0 ? (
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <ul className="space-y-2 text-sm leading-relaxed text-[var(--text)]">
                {notice.release.highlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <Check
                      size={15}
                      weight="bold"
                      className="mt-1 shrink-0 text-[var(--primary)]"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex items-center justify-end border-t border-[var(--border-subtle)] px-5 py-3">
            <button
              type="button"
              autoFocus
              disabled={updating}
              onClick={() => void handleConfirmUpdate()}
              className="min-h-[40px] rounded-xl bg-[var(--primary)] px-5 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-60 cursor-pointer"
            >
              {updating ? 'Memperbarui...' : 'Perbarui'}
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
