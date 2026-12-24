import { defineConfig } from 'vitest/config';

// tests/e2e is Playwright (npm run test:e2e), not vitest.
export default defineConfig({
  test: {
    // Two separate test projects, each with its own settings.
    projects: [
      {
        test: {
          name: 'backend',
          environment: 'node',
          include: ['tests/backend/**/*.test.ts', 'tests/shared/**/*.test.ts'],
          // Sets the admin credentials before any app module loads (login.ts reads them at import time).
          setupFiles: ['tests/backend/setup.ts'],
        },
      },
      {
        oxc: { jsx: { runtime: 'automatic' } },
        test: {
          name: 'frontend',
          environment: 'jsdom',
          include: ['tests/frontend/**/*.test.{ts,tsx}'],
        },
      },
    ],
  },
});
