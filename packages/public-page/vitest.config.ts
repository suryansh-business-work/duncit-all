import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // One copy of each provider-carrying library, or the MockedProvider context is not the one read.
    dedupe: ['react', 'react-dom', '@mui/material', '@apollo/client'],
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./__tests__/setup.ts'],
    include: ['__tests__/**/*.test.{ts,tsx}'],
    // The card mounts MUI's Snackbar, Dialog and Select; under coverage on a shared CI box that is slow.
    testTimeout: 30_000,
    coverage: {
      provider: 'v8',
      // Vitest writes NO coverage report when a test fails (reportOnFailure defaults
      // to false), so one red suite would delete this workspace's lcov and SonarQube
      // would read the silence as 0%.
      reportOnFailure: true,
      // `text` + skipFull names the files below 100% in the CI log.
      reporter: ['text-summary', 'lcov', ['text', { skipFull: true }]],
      reportsDirectory: './coverage',
      include: ['src/**'],
      // Pure re-export barrel — nothing executable to cover.
      exclude: ['src/index.ts'],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
