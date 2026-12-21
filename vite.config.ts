import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  root: resolve(import.meta.dirname, 'apps/player'),
  base: process.env.GITHUB_ACTIONS ? '/roots_adventures/' : './',
  publicDir: false,
  server: { host: '0.0.0.0', allowedHosts: true },
  preview: { host: '0.0.0.0', allowedHosts: true },
  build: { outDir: resolve(import.meta.dirname, 'dist'), emptyOutDir: true },
});
