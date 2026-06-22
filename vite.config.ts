import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// The console is a static SPA: it imports the committed pipeline run
// (web/run.json, produced by `make demo`) at build time. No backend, no keys.
export default defineConfig({
  root: 'apps/web',
  plugins: [react()],
  resolve: {
    alias: {
      // The single source of truth for every number on screen.
      '@run': resolve(__dirname, 'web/run.json'),
    },
  },
  build: {
    outDir: '../../web-dist',
    emptyOutDir: true,
  },
  server: {
    port: 5174,
  },
});
