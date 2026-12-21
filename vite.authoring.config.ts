import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const playerPort = Number(process.env.PLAYER_PREVIEW_PORT || 5175);

export default defineConfig({
  root: resolve(import.meta.dirname, 'apps/authoring'),
  build: { outDir: resolve(import.meta.dirname, 'dist-authoring'), emptyOutDir: true },
  server: {
    host: '0.0.0.0',
    port: 5174,
    strictPort: true,
    allowedHosts: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:4178' },
      '/preview': {
        target: `http://127.0.0.1:${playerPort}`,
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
