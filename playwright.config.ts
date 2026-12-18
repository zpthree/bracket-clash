import { defineConfig } from '@playwright/test';

export default defineConfig({
  workers: 1, // Tests share the single-process address-based resource budgets.
  testDir: './tests',
  testMatch: '**/*.e2e.ts',
  use: {
    baseURL: process.env.BRACKET_TEST_ORIGIN ?? 'http://127.0.0.1:10320',
    browserName: 'chromium'
  },
  reporter: 'list'
});
