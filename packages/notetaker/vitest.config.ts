import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: false,
    // `*.form.cy.tsx` is the repo-wide name for a form spec, which vitest's default include does not match.
    include: ['__tests__/**/*.test.{ts,tsx}', 'src/**/*.form.cy.tsx'],
    setupFiles: ['./__tests__/setup.ts'],
    coverage: {
      provider: 'v8',
      // No report on a red run would read as 0% in SonarQube; keep the lcov.
      reportOnFailure: true,
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**'],
      // Barrels, the gql documents and type-only modules carry nothing executable; form specs are tests.
      exclude: ['src/index.ts', 'src/operations.ts', 'src/**/index.tsx', 'src/**/*.cy.tsx', 'src/forms/notetaker-action-items/notetaker-action-items.types.tsx'],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
