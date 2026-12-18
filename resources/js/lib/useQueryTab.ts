import { useCallback, useEffect, useState } from 'react';

/**
 * Menyimpan tab/sub-halaman aktif di query string URL supaya tidak kembali
 * ke tab pertama ketika halaman di-reload.
 */
export function useQueryTab<T extends string>(
  key: string,
  defaultValue: T,
  values: readonly T[],
): [T, (next: T) => void] {
  const read = useCallback(() => {
    const raw = new URLSearchParams(window.location.search).get(key);
    return raw && values.includes(raw as T) ? (raw as T) : defaultValue;
  }, [key, defaultValue, values]);

  const [value, setValue] = useState<T>(read);

  useEffect(() => {
    const onPopState = () => setValue(read());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [read]);

  const set = useCallback(
    (next: T) => {
      setValue(next);
      const params = new URLSearchParams(window.location.search);
      if (next === defaultValue) {
        params.delete(key);
      } else {
        params.set(key, next);
      }
      const qs = params.toString();
      window.history.replaceState(
        window.history.state,
        '',
        `${window.location.pathname}${qs ? `?${qs}` : ''}`,
      );
    },
    [key, defaultValue],
  );

  return [value, set];
}
