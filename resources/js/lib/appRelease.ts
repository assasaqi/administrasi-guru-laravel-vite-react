export interface AppReleaseInfo {
  version: string;
  releasedAt: string;
  title: string;
  highlights: string[];
}

declare const __APP_RELEASE__: AppReleaseInfo | undefined;

export const SEEN_VERSION_STORAGE_KEY = 'simpa_seen_app_version';
export const SW_UPDATE_EVENT = 'simpa:sw-update-available';

const FALLBACK_RELEASE: AppReleaseInfo = {
  version: '2026.12.25-11',
  releasedAt: '25 Desember 2026',
  title: 'Pembaruan Tersedia',
  highlights: [],
};

export function getCurrentRelease(): AppReleaseInfo {
  if (typeof __APP_RELEASE__ !== 'undefined' && __APP_RELEASE__?.version) {
    return __APP_RELEASE__;
  }
  return FALLBACK_RELEASE;
}

export function getSeenReleaseVersion(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(SEEN_VERSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function markReleaseVersionSeen(version: string): void {
  if (typeof window === 'undefined' || !version) return;
  try {
    window.localStorage.setItem(SEEN_VERSION_STORAGE_KEY, version);
  } catch {
    // Abaikan jika penyimpanan browser dibatasi (mode privat).
  }
}

export async function fetchRemoteRelease(
  fetchImpl: typeof fetch = fetch,
): Promise<AppReleaseInfo | null> {
  try {
    const res = await fetchImpl(`/version.json?ts=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<AppReleaseInfo>;
    if (!data || typeof data.version !== 'string' || !data.version.trim()) {
      return null;
    }
    return {
      version: data.version.trim(),
      releasedAt: typeof data.releasedAt === 'string' ? data.releasedAt.trim() : '',
          title:
        typeof data.title === 'string' && data.title.trim()
          ? data.title.trim()
          : 'Pembaruan Tersedia',
      highlights: Array.isArray(data.highlights)
        ? data.highlights.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
        : [],
    };
  } catch {
    return null;
  }
}
