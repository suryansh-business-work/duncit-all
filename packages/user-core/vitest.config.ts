import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['__tests__/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      // Vitest writes NO coverage report when a test fails (reportOnFailure defaults
      // to false), so one red suite deleted this whole workspace's lcov and SonarQube
      // read the silence as 0%.
      reportOnFailure: true,
      // lcov is what SonarQube reads (sonar.javascript.lcov.reportPaths).
      // text with skipFull names the files below 100% in the CI log, so a gap can be found without a local run.
      reporter: ['text-summary', 'lcov', ['text', { skipFull: true }]],
      reportsDirectory: './coverage',
      include: ['src/**/*.ts'],
      // Pure re-export barrel and type-only module, no logic to cover —
      // matches sonar.coverage.exclusions.
      exclude: ['src/index.ts', 'src/types.ts'],
      thresholds: { lines: 100, statements: 100, functions: 100, branches: 100 },
    },
  },
});
