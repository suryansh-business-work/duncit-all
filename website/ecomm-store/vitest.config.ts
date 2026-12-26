import { defineConfig } from 'vitest/config';

// Node by default: the configuration, the SSR contract and the HTML server
// under server/ never touch the DOM. The page tests, which draw the real app
// over a stand-in network, ask for jsdom at the top of their file.
export default defineConfig({
  test: {
    environment: 'node',
    // The page tests draw the whole store, which a busy CI runner does slowly.
    testTimeout: 30_000,
    include: ['src/**/__tests__/**/*.test.{ts,tsx}', 'server/**/__tests__/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // Vitest writes NO coverage report when a test fails (reportOnFailure defaults
      // to false), so one red suite would delete this workspace's lcov and SonarQube
      // would read the silence as 0%.
      reportOnFailure: true,
      reporter: ['text-summary', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}', 'server/**/*.ts'],
      exclude: ['**/__tests__/**', 'src/vite-env.d.ts', 'src/main.tsx'],
    },
  },
});
