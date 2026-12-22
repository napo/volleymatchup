// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { pwaPlugin } from './scripts/pwa-plugin.ts';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/',
  plugins: [react(), pwaPlugin(pkg.version)],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    // Only pdf.js (read when a scoresheet PDF is opened, loaded on demand) is above 500 kB; the first screen is far below.
    chunkSizeWarningLimit: 1300,
    rolldownOptions: {
      output: {
        // React and the texts change less often than the app: separate files, cached by the browser and the PWA between versions.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'messages', test: /src[\\/]i18n[\\/]messages\.ts$/ },
          ],
        },
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'scripts/**/*.test.ts'],
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    environment: 'node',
    testTimeout: 30000,
  },
});
