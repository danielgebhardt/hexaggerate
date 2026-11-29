import { defineConfig } from 'vitest/config';

import { readFileSync } from 'node:fs';
import { webApp } from './scripts/lib/webapp.ts';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const run = process.env.GITHUB_RUN_NUMBER;

export default defineConfig({
  // Relative paths so the same build works in a WebView and under a sub-path (GitHub Pages).
  base: './',
  // Installable offline web app: manifest, icons and service worker (see scripts/lib/webapp.ts).
  plugins: [webApp()],
  define: { __APP_VERSION__: JSON.stringify(run ? `0.1.${run}` : `${pkg.version}-dev`) },
  build: { target: 'es2022', chunkSizeWarningLimit: 3000 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
