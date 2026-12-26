import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { createManifest } from './manifest.ts';

const src = resolve(import.meta.dirname, 'src');

function manifestPlugin(webBaseUrl: string): Plugin {
  return {
    name: 'emit-manifest',
    generateBundle() {
      const manifest = createManifest(
        process.env.EXTENSION_VERSION ?? '1.0.0',
        webBaseUrl
      );
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.json',
        source: JSON.stringify(manifest, null, 2),
      });
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const { VITE_WEB_BASE_URL: webBaseUrl } = loadEnv(mode, import.meta.dirname);
  if (command === 'build' && !webBaseUrl) {
    throw new Error(
      'VITE_WEB_BASE_URL is not set. See extension/.env.example.'
    );
  }

  return {
    resolve: {
      alias: {
        '@src': src,
        '@assets': resolve(src, 'assets'),
        '@pages': resolve(src, 'pages'),
      },
    },
    plugins: [react(), manifestPlugin(webBaseUrl)],
    build: {
      // The bridge is built into the same folder at the same time while watching
      emptyOutDir: mode !== 'development',
      rollupOptions: {
        input: {
          popup: resolve(src, 'pages/popup/index.html'),
          background: resolve(src, 'background/index.ts'),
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
  };
});
