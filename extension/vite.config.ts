import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { createManifest } from './manifest';

const src = resolve(import.meta.dirname, 'src');

function manifestPlugin(): Plugin {
  return {
    name: 'emit-manifest',
    generateBundle() {
      const manifest = createManifest(process.env.EXTENSION_VERSION ?? '1.0.0');
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.json',
        source: JSON.stringify(manifest, null, 2),
      });
    },
  };
}

export default defineConfig({
  resolve: {
    alias: {
      '@src': src,
      '@assets': resolve(src, 'assets'),
      '@pages': resolve(src, 'pages'),
    },
  },
  plugins: [react(), manifestPlugin()],
  build: {
    rollupOptions: {
      input: {
        popup: resolve(src, 'pages/popup/index.html'),
        background: resolve(src, 'pages/background/index.ts'),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === 'background'
            ? 'background.js'
            : 'assets/[name].[hash].js',
      },
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        silenceDeprecations: ['color-functions', 'global-builtin', 'import'],
      },
    },
  },
  test: {
    name: 'extension',
    environment: 'jsdom',
    env: { TZ: 'America/Sao_Paulo' },
  },
});
