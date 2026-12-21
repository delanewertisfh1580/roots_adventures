import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const repositoryRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  server: { host: '0.0.0.0', allowedHosts: true, fs: { allow: [repositoryRoot] } },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        menu: fileURLToPath(new URL('./index.html', import.meta.url)),
        gameplay: fileURLToPath(new URL('./gameplay.html', import.meta.url)),
      },
    },
  },
});
