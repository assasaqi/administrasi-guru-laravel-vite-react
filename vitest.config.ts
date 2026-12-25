import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

function readAppRelease() {
  try {
    return JSON.parse(
      readFileSync(fileURLToPath(new URL('./public/version.json', import.meta.url)), 'utf8'),
    );
  } catch {
    return null;
  }
}

export default defineConfig({
  define: {
    __APP_RELEASE__: JSON.stringify(readAppRelease()),
  },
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
