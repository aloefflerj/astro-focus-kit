import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  css: { preprocessorOptions: { scss: { silenceDeprecations: ['color-functions', 'global-builtin', 'import'] } } },
  test: {
    name: 'web',
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    env: { TZ: 'America/Sao_Paulo' },
  },
})
