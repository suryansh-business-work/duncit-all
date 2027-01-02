import { defineConfig } from 'vitest/config';

const FULL = { statements: 100, branches: 100, functions: 100, lines: 100 };

export default defineConfig({
  resolve: {
    // One copy of each provider-carrying library, or the MockedProvider context is not the one read.
    dedupe: ['react', 'react-dom', 'react-hook-form', '@mui/material', '@apollo/client'],
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./__tests__/setup.ts'],
    include: ['__tests__/**/*.test.{ts,tsx}'],
    // The items form mounts several cards of MUI fields; under coverage on a shared CI box that is slow.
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
      // Every file is measured and reported, including the ones no suite covers yet.
      include: ['src/**'],
      // Pure re-export barrels and type-only modules — nothing executable to cover.
      exclude: ['src/index.ts', 'src/**/index.{ts,tsx}', 'src/types.ts', 'src/**/types.ts', 'src/**/*.types.tsx'],
      // Held at 100% where suites exist. There is no package-wide floor yet: add a
      // file here when its suite arrives, never remove one.
      thresholds: {
        'src/items/*.tsx': FULL,
        'src/bookings/detail/RentalProofsSection.tsx': FULL,
        'src/bookings/detail/RentalSummarySection.tsx': FULL,
      },
    },
  },
});
