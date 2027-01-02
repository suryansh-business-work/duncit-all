import { defineConfig } from 'vitest/config';

const FULL = { statements: 100, branches: 100, functions: 100, lines: 100 };

export default defineConfig({
  resolve: {
    // One copy of each provider-carrying library, or a provider's context is not the one read.
    dedupe: ['react', 'react-dom', '@mui/material', '@apollo/client'],
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./__tests__/setup.ts'],
    include: ['__tests__/**/*.test.{ts,tsx}'],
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
      exclude: ['src/index.ts', 'src/**/index.tsx', 'src/**/*.types.tsx'],
      // Held at 100% where suites exist. There is no package-wide floor yet: add a
      // file here when its suite arrives, never remove one.
      thresholds: {
        'src/board/GigCategoryStrip.tsx': FULL,
        'src/detail/GigDetailDock.tsx': FULL,
        'src/form/gig-job/GigFormDock.tsx': FULL,
      },
    },
  },
});
