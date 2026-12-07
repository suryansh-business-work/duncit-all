import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    include: ['__tests__/**/*.test.{ts,tsx}'],
    setupFiles: ['./__tests__/setup.ts'],
    // Slot days and times are grouped in the runner's own zone; one zone keeps them the same on every machine.
    env: { TZ: 'UTC' },
    coverage: {
      provider: 'v8',
      // Vitest writes NO coverage report when a test fails, so one red suite
      // would delete this workspace's lcov and SonarQube would read the
      // silence as 0%.
      reportOnFailure: true,
      reporter: ['text-summary', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**'],
      // Barrel files only re-export: the compiler erases them, so they hold no line to run.
      exclude: ['src/index.ts', 'src/react/index.ts'],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
