import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@madrasah/shared': fileURLToPath(new URL('./resources/js/lib/shared.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./resources/js/__tests__/setup.ts'],
    include: ['resources/js/__tests__/**/*.test.{ts,tsx}'],
  },
});
