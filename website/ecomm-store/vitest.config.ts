import { defineConfig } from 'vitest/config';

// The store's unit-testable logic: the configuration and SSR contract under
// src (src/config, src/app) and the HTML server under server/. Node, not jsdom:
// none of it touches the DOM — the browser hand-off is tested through a plain
// window-shaped object.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/__tests__/**/*.test.{ts,tsx}', 'server/**/__tests__/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // Vitest writes NO coverage report when a test fails (reportOnFailure defaults
      // to false), so one red suite would delete this workspace's lcov and SonarQube
      // would read the silence as 0%.
      reportOnFailure: true,
      reporter: ['text-summary', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}', 'server/**/*.ts'],
      exclude: ['**/__tests__/**', 'src/vite-env.d.ts', 'src/main.tsx'],
    },
  },
});
