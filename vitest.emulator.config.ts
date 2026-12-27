import { defineConfig } from 'vitest/config';

const env = { TZ: 'America/Sao_Paulo' };
const connectorSource = new URL('./connector/src/', import.meta.url).pathname;

// Tests that need the Firestore emulator. Run them with `npm run test:emulator`.
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'data',
          include: [
            'firebase/test/**/*.test.ts',
            'shared/test-emulator/**/*.test.ts',
          ],
          env,
        },
      },
      {
        // The same as in connector/wrangler.jsonc
        resolve: {
          alias: {
            'firebase/firestore/lite': `${connectorSource}firestoreLite.ts`,
          },
        },
        test: {
          name: 'connector',
          include: ['connector/test-emulator/**/*.test.ts'],
          env: { TZ: 'UTC' },
        },
      },
    ],
  },
});
