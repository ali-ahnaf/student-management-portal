import { defineConfig } from 'vitest/config';

// tests/e2e is Playwright (npm run test:e2e), not vitest.
export default defineConfig({
  test: {
    environment: 'node',
    environmentOptions: {
      jsdom: {
        url: 'http://localhost/',
      },
    },
    environmentMatchGlobs: [
      ['tests/frontend/**/*.test.ts', 'jsdom'],
      ['tests/frontend/**/*.test.tsx', 'jsdom'],
    ],
    include: ['tests/backend/**/*.test.ts',
      'tests/shared/**/*.test.ts',
      'tests/frontend/**/*.test.ts',
      'tests/frontend/**/*.test.tsx'],
    // Sets the admin credentials before any app module loads (login.ts reads them at import time).
    setupFiles: ['tests/backend/setup.ts'],
  },
});
