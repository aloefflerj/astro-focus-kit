import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Content scripts cannot use imports, so this one is built on its own as a single file.
export default defineConfig({
  publicDir: false,
  build: {
    emptyOutDir: false,
    lib: {
      entry: resolve(import.meta.dirname, 'src/content/bridge.ts'),
      name: 'bridge',
      formats: ['iife'],
      fileName: () => 'bridge.js',
    },
  },
});
