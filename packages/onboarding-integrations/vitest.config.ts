import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['__tests__/**/*.test.{ts,tsx}', 'src/**/*.cy.tsx'],
    setupFiles: ['./__tests__/setup.ts'],
    coverage: {
      provider: 'v8',
      // No report on a red run would read as 0% in SonarQube; keep the lcov.
      reportOnFailure: true,
      reporter: ['text-summary', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**'],
      // The barrel, the gql documents and type-only modules carry nothing executable.
      exclude: ['src/index.ts', 'src/**/*.d.ts', 'src/queries.ts', 'src/types.ts', 'src/**/*.cy.tsx'],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
