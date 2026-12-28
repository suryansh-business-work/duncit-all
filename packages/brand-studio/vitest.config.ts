import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: false,
    // `*.form.cy.tsx` is the repo-wide name for a form spec, which vitest's default include does not match.
    include: ['__tests__/**/*.test.{ts,tsx}', 'src/**/*.{test,cy}.{ts,tsx}'],
    setupFiles: ['./__tests__/setup.ts'],
    // A dialog that opens, validates and saves takes a few seconds under coverage on a shared CI box.
    testTimeout: 30_000,
    coverage: {
      provider: 'v8',
      // Vitest writes NO coverage report when a test fails (reportOnFailure defaults
      // to false), so one red suite would delete this workspace's lcov and SonarQube
      // would read the silence as 0%.
      reportOnFailure: true,
      // lcov is what SonarQube reads (sonar.javascript.lcov.reportPaths).
      reporter: ['text-summary', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**'],
      // Pure re-export barrels, the parsed document strings, the types and the specs themselves.
      exclude: ['src/index.ts', 'src/listings-table.ts', 'src/**/__tests__/**', 'src/**/*.test.{ts,tsx}', 'src/**/index.{ts,tsx}', 'src/**/*.types.ts', 'src/**/*.d.ts', 'src/**/*.cy.{ts,tsx}'],
    },
  },
});
