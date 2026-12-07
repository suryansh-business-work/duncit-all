import { defineConfig } from 'vitest/config';

// Astro `.astro` files are declarative markup (globally coverage-excluded).
// The unit-testable logic on this site is the build-time data layer under
// src/lib and src/config, and the meeting booking island under src/booking
// (React, tested in jsdom: each of its test files opts in with a
// `@vitest-environment jsdom` comment so the data-layer tests keep Node).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    setupFiles: ['./src/test-setup.ts'],
    // Slot days and times are grouped in the runner's own zone; one zone keeps them the same on every machine.
    env: { TZ: 'UTC' },
    // The booking's full-flow tests click through every step (1-2 s alone); on a busy CI runner that
    // crosses the 5 s default, so they get room. A real hang still fails.
    testTimeout: 15_000,
    coverage: {
      provider: 'v8',
      // Vitest writes NO coverage report when a test fails (reportOnFailure defaults
      // to false), so one red suite deleted this whole workspace's lcov and SonarQube
      // read the silence as 0%.
      reportOnFailure: true,
      reporter: ['text-summary', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/lib/**', 'src/utils/**', 'src/config/**', 'src/booking/**'],
      exclude: ['src/pages/**', '**/*.astro', '**/*.config.*', 'src/env.d.ts', 'src/test-setup.ts', '**/__tests__/**', '**/*.test.*'],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
