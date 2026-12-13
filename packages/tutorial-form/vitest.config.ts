import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['__tests__/**/*.test.{ts,tsx}', 'src/**/*.form.cy.{ts,tsx}'],
    setupFiles: ['./__tests__/setup.ts'],
    testTimeout: 30_000,
    coverage: {
      provider: 'v8',
      // No report when a test fails would leave SonarQube reading 0%.
      reportOnFailure: true,
      reporter: ['text-summary', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**'],
      // Re-export barrels carry no logic; the cy spec is a test.
      exclude: ['src/index.ts', 'src/**/index.{ts,tsx}', 'src/**/*.cy.{ts,tsx}'],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
