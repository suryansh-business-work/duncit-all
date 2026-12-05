import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./vitest.setup.ts'],
    // The forms' schema specs sit beside them as *.form.cy.tsx (the form structure rule).
    include: ['__tests__/**/*.test.{ts,tsx}', 'src/**/*.form.cy.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      // Vitest writes NO coverage report when a test fails (reportOnFailure defaults
      // to false), so one red suite deleted this whole workspace's lcov and SonarQube
      // read the silence as 0%.
      reportOnFailure: true,
      // lcov is what SonarQube reads (sonar.javascript.lcov.reportPaths).
      reporter: ['text', 'text-summary', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**'],
      // Re-export barrels and type-only modules (types.ts, config-props.ts) — nothing executable to cover.
      exclude: ['src/index.ts', 'src/**/*.d.ts', 'src/**/index.ts', 'src/**/*.cy.{ts,tsx}', 'src/types.ts', 'src/builder/inspector/config-props.ts'],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
