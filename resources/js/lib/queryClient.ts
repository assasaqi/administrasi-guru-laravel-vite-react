import { QueryClient } from '@tanstack/react-query';

/**
 * Instance tunggal dipakai oleh React Query dan oleh penjaga rute (beforeLoad),
 * agar sesi login tidak diambil ulang dari server pada setiap pindah halaman.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

/** Lama data sesi dianggap segar saat navigasi (ms). */
export const AUTH_STALE_TIME = 5 * 60_000;
