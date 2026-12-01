import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./__tests__/unit-tests/setup.ts'],
    // Loading the whole shell under v8 instrumentation on a shared CI box can
    // take seconds.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // A form's own `<form>.form.cy.tsx` stays beside it, as the form-folder structure has it.
    include: ['__tests__/unit-tests/**/*.{test,spec}.{ts,tsx}', 'src/**/*.form.cy.{ts,tsx}'],
    exclude: ['node_modules/**', 'dist/**'],
    coverage: {
      provider: 'v8',
      // Vitest writes NO coverage report when a test fails, so one red suite
      // would delete this workspace's lcov and SonarQube would read it as 0%.
      reportOnFailure: true,
      reporter: ['text', 'text-summary', 'json-summary', 'lcov'],
      reportsDirectory: path.resolve(projectRoot, 'coverage'),
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.d.ts',
        'src/**/*.cy.{ts,tsx}',
        // React root bootstrap: mountWelcomePortal render side-effect, no unit logic.
        'src/main.tsx',
      ],
      // The SonarQube quality gate's new-code floor, on all four metrics.
      thresholds: { lines: 85, statements: 85, functions: 85, branches: 85 },
    },
  },
});
