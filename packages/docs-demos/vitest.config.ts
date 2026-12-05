import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    include: ['__tests__/**/*.test.ts'],
    maxWorkers: 4,
    coverage: {
      provider: 'v8',
      // Vitest writes no report when a test fails; SonarQube would read the silence as 0%.
      reportOnFailure: true,
      // lcov is what SonarQube reads; text with skipFull names the files below 100% in the CI log.
      reporter: ['text-summary', 'lcov', ['text', { skipFull: true }]],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      // Pure re-export barrel, no logic — matches sonar.coverage.exclusions.
      exclude: ['src/index.ts'],
    },
  },
});
