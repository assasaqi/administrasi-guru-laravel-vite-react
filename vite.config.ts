import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';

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
  plugins: [
    laravel({
      input: ['resources/js/main.tsx'],
      refresh: true,
    }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@madrasah/shared': fileURLToPath(new URL('./resources/js/lib/shared.ts', import.meta.url)),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5174,
    watch: {
      // `release` berisi ZIP besar; menontonnya membuat Vite crash EBUSY saat file ditulis.
      ignored: ['**/storage/framework/views/**', '**/release/**'],
    },
  },
});
