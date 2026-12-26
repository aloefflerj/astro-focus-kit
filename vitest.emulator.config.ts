import { defineConfig } from 'vitest/config';

// Tests that need the Firestore emulator. Run them with `npm run test:emulator`.
export default defineConfig({
  test: {
    include: ['firebase/test/**/*.test.ts', 'shared/test-emulator/**/*.test.ts'],
    env: { TZ: 'America/Sao_Paulo' },
  },
});
