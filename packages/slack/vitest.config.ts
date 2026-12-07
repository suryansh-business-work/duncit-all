import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The root toolkit runs on the server too, so its tests stay in node; the
    // ./mui tests opt into jsdom with a `@vitest-environment jsdom` docblock.
    environment: 'node',
    globals: false,
    setupFiles: ['./vitest.setup.ts'],
    include: ['__tests__/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      // Vitest writes NO coverage report when a test fails (reportOnFailure defaults
      // to false), so one red suite deleted this whole workspace's lcov and SonarQube
      // read the silence as 0%.
      reportOnFailure: true,
      reporter: ['text-summary', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**'],
      // Type-only modules: TypeScript erases them,
      // so there is no line in them to cover.
      exclude: ['src/index.ts', 'src/**/*.d.ts', 'src/**/index.ts', 'src/**/types.ts'],
      thresholds: { lines: 100, statements: 100, functions: 100, branches: 100 },
    },
  },
});
