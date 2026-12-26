import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'shared',
    include: ['src/**/*.test.ts'],
    env: { TZ: 'America/Sao_Paulo' },
  },
});
