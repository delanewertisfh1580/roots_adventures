import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  root: resolve(import.meta.dirname, 'apps/player'),
  base: process.env.GITHUB_ACTIONS ? '/roots_adventures/' : './',
  publicDir: false,
  // Assets are requested with a fixed ?v= query, so the dev server must never let the browser
  // keep a stale copy: a cached stylesheet shows an old screen even after the code is fixed.
  server: { host: '0.0.0.0', allowedHosts: true, headers: { 'Cache-Control': 'no-store' } },
  preview: { host: '0.0.0.0', allowedHosts: true },
  build: { outDir: resolve(import.meta.dirname, 'dist'), emptyOutDir: true },
});
