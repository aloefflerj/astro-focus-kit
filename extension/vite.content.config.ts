import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Content scripts cannot use imports, so each one is built on its own as a single file.
export const contentScript = (name: string) =>
  defineConfig({
    publicDir: false,
    build: {
      emptyOutDir: false,
      lib: {
        entry: resolve(import.meta.dirname, `src/content/${name}.ts`),
        name,
        formats: ['iife'],
        fileName: () => `${name}.js`,
      },
    },
  });

export default contentScript('bridge');
