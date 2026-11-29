import { defineConfig } from 'vite';
import { webApp } from './scripts/lib/webapp.ts';

export default defineConfig({
  // Relative paths so the same build works in a WebView and under a sub-path such as
  // GitHub Pages (https://<owner>.github.io/<repo>/).
  base: './',
  // Installable offline web app: manifest, icons and service worker (see scripts/lib/webapp.ts).
  plugins: [webApp()],
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 2000,
  },
});
